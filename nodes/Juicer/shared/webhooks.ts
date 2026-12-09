import { createHmac, timingSafeEqual } from 'crypto';
import {
	NodeApiError,
	NodeOperationError,
	type IDataObject,
	type IHookFunctions,
	type IWebhookFunctions,
	type JsonObject,
} from 'n8n-workflow';
import { juicerApiRequest } from './transport';

// Webhook registration shared by every Juicer trigger node. Each trigger has an `events`
// multi-select; this subscribes a Juicer webhook to those events at the node's URL and
// keeps its signing secret in the node's static data.

type JuicerWebhook = {
	id: number;
	url: string;
	status: 'active' | 'paused' | 'disabled';
};

export type NodeStaticData = {
	webhookId?: number;
	webhookSecret?: string;
};

export type DeliveryBody = {
	id: number;
	event: string;
	occurred_at: string;
	data: IDataObject;
};

async function listWebhooks(this: IHookFunctions): Promise<JuicerWebhook[]> {
	const webhooks: JuicerWebhook[] = [];
	let page = 1;
	let totalPages = 1;

	do {
		const response = await juicerApiRequest.call(this, 'GET', '/webhooks', undefined, {
			page,
			per_page: 100,
		});
		webhooks.push(...((response.data ?? []) as JuicerWebhook[]));
		totalPages =
			((response.meta as IDataObject | undefined)?.total_pages as number | undefined) ?? 1;
		page += 1;
	} while (page <= totalPages);

	return webhooks;
}

async function deleteWebhook(this: IHookFunctions, webhookId: number): Promise<void> {
	try {
		await juicerApiRequest.call(this, 'DELETE', `/webhooks/${webhookId}`);
	} catch (error) {
		const apiError = error as NodeApiError;
		// Already gone on Juicer's side (deleted in the dashboard, or by an earlier run).
		if (apiError.httpCode === '404') return;
		throw new NodeApiError(this.getNode(), error as JsonObject, {
			message: apiError.message,
			description: apiError.description ?? undefined,
			httpCode: apiError.httpCode ?? undefined,
		});
	}
}

export function signatureMatches(
	rawBody: Buffer,
	signatureHeader: string | undefined,
	secret: string,
): boolean {
	if (!signatureHeader) return false;

	const expected = Buffer.from(
		`sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`,
	);
	const received = Buffer.from(signatureHeader);

	return expected.length === received.length && timingSafeEqual(expected, received);
}

export const juicerWebhookMethods = {
	default: {
		async checkExists(this: IHookFunctions): Promise<boolean> {
			const staticData = this.getWorkflowStaticData('node') as NodeStaticData;
			if (!staticData.webhookId || !staticData.webhookSecret) return false;

			const webhookUrl = this.getNodeWebhookUrl('default');
			const webhooks = await listWebhooks.call(this);
			const existing = webhooks.find((webhook) => webhook.id === staticData.webhookId);

			if (existing && existing.url === webhookUrl && existing.status !== 'disabled') return true;

			// Juicer disables a webhook after 10 failed deliveries; replace it rather than reuse it.
			if (existing) await deleteWebhook.call(this, existing.id);
			delete staticData.webhookId;
			delete staticData.webhookSecret;
			return false;
		},

		async create(this: IHookFunctions): Promise<boolean> {
			const webhookUrl = this.getNodeWebhookUrl('default');
			if (!webhookUrl?.startsWith('https://')) {
				throw new NodeOperationError(
					this.getNode(),
					`Juicer only delivers webhooks to HTTPS URLs, but this n8n's webhook URL is ${webhookUrl ?? 'unknown'}`,
					{
						description:
							'Use n8n Cloud, or give your self-hosted n8n a public HTTPS address with the WEBHOOK_URL setting.',
					},
				);
			}

			const events = this.getNodeParameter('events') as string[];

			// A webhook already pointing at this URL was made by an earlier activation whose
			// secret is lost, so its deliveries can't be verified. Remove it first.
			const webhooks = await listWebhooks.call(this);
			for (const orphan of webhooks.filter((webhook) => webhook.url === webhookUrl)) {
				await deleteWebhook.call(this, orphan.id);
			}

			const response = await juicerApiRequest.call(this, 'POST', '/webhooks', {
				url: webhookUrl,
				subscribed_events: events,
			});
			const created = (response.data ?? {}) as { id?: number; secret?: string };
			if (!created.id || !created.secret) {
				throw new NodeApiError(this.getNode(), response as JsonObject, {
					message: 'Juicer did not return a webhook ID and secret',
				});
			}

			const staticData = this.getWorkflowStaticData('node') as NodeStaticData;
			staticData.webhookId = created.id;
			staticData.webhookSecret = created.secret;
			return true;
		},

		async delete(this: IHookFunctions): Promise<boolean> {
			const staticData = this.getWorkflowStaticData('node') as NodeStaticData;
			if (staticData.webhookId) await deleteWebhook.call(this, staticData.webhookId);

			delete staticData.webhookId;
			delete staticData.webhookSecret;
			return true;
		},
	},
};

// Verifies the delivery signature. Answers 401 and returns false when it does not match.
export async function verifyJuicerDelivery(this: IWebhookFunctions): Promise<boolean> {
	const request = this.getRequestObject();
	const staticData = this.getWorkflowStaticData('node') as NodeStaticData;

	if (!request.rawBody) await request.readRawBody();
	const signature = this.getHeaderData()['x-juicer-signature'] as string | undefined;

	if (
		staticData.webhookSecret &&
		signatureMatches(request.rawBody, signature, staticData.webhookSecret)
	) {
		return true;
	}

	this.getResponseObject().status(401).send('Invalid Juicer signature');
	return false;
}
