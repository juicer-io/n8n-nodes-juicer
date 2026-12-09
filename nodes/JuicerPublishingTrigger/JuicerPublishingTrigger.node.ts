import {
	NodeConnectionTypes,
	type IDataObject,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';
import {
	juicerWebhookMethods,
	verifyJuicerDelivery,
	type DeliveryBody,
} from '../Juicer/shared/webhooks';

export class JuicerPublishingTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Juicer Publishing Trigger',
		name: 'juicerPublishingTrigger',
		icon: { light: 'file:../../icons/juicer.svg', dark: 'file:../../icons/juicer.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{ $parameter["events"].join(", ") }}',
		description:
			'Starts the workflow when a post made with Juicer Publishing goes live or fails, or a channel expires',
		defaults: {
			name: 'Juicer Publishing Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'juicerApi',
				required: true,
			},
		],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'Juicer only delivers to HTTPS URLs. n8n Cloud works as is; a self-hosted n8n needs a public HTTPS address (set WEBHOOK_URL).',
				name: 'httpsNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: [
					{
						name: 'Channel Expired',
						value: 'publishing.channel.expired',
						description: 'A publishing channel lost its authorization and must be reconnected',
					},
					{
						name: 'Post Failed',
						value: 'publishing.post.failed',
						description: 'A post failed on at least one channel once every channel answered',
					},
					{
						name: 'Post Published',
						value: 'publishing.post.published',
						description: 'A post went live on its channels',
					},
				],
				default: ['publishing.post.published', 'publishing.post.failed'],
			},
		],
	};

	webhookMethods = juicerWebhookMethods;

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		if (!(await verifyJuicerDelivery.call(this))) return { noWebhookResponse: true };

		const body = this.getBodyData() as unknown as DeliveryBody;
		const events = this.getNodeParameter('events') as string[];
		const isTest = body.data?.test === true;

		if (!isTest && !events.includes(body.event)) return { webhookResponse: 'ignored' };

		// One item per delivery: the post (or channel) itself, with the event alongside.
		const subject = (body.data?.post ?? body.data?.channel) as IDataObject | undefined;
		if (isTest || !subject) return { workflowData: [[{ json: body as unknown as IDataObject }]] };

		return {
			workflowData: [
				[
					{
						json: {
							...subject,
							juicer_event_id: body.id,
							juicer_event: body.event,
							occurred_at: body.occurred_at,
						},
					},
				],
			],
		};
	}
}
