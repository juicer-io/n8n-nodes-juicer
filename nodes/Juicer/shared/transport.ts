import {
	NodeApiError,
	sleep,
	type IDataObject,
	type IExecuteFunctions,
	type IExecuteSingleFunctions,
	type IHookFunctions,
	type IHttpRequestMethods,
	type IHttpRequestOptions,
	type ILoadOptionsFunctions,
	type IN8nHttpFullResponse,
	type INodeExecutionData,
	type JsonObject,
} from 'n8n-workflow';

export const JUICER_API_BASE_URL = 'https://api.juicer.io/v1';

// The Juicer API reads this header to attribute traffic by client. Any value other
// than `mcp` is billed as ordinary API usage, so `n8n` only changes attribution.
export const JUICER_CLIENT_HEADERS = {
	'X-Juicer-Client': 'n8n',
};

type JuicerErrorBody = {
	error?: {
		code?: string;
		message?: string;
		details?: Record<string, unknown> | null;
		action?: {
			type?: string;
			upgrade_url?: string;
			connection_url?: string;
			checkout_url?: string;
		} | null;
	};
};

function actionLink(body: JuicerErrorBody): string | undefined {
	const action = body.error?.action;
	if (!action) return undefined;
	return action.checkout_url ?? action.upgrade_url ?? action.connection_url;
}

// Most endpoints list strings per field; publishing errors also carry objects
// (e.g. `details.channels[]` naming each refusing channel and its reasons).
function formatDetail(value: unknown): string {
	if (Array.isArray(value) && value.every((entry) => typeof entry === 'string')) {
		return value.join(', ');
	}
	return typeof value === 'string' ? value : JSON.stringify(value);
}

export function describeJuicerError(
	body: JuicerErrorBody,
	statusCode: number,
): {
	message: string;
	description: string;
} {
	const code = body.error?.code ?? `http_${statusCode}`;
	const message = body.error?.message ?? `The Juicer API returned HTTP ${statusCode}`;
	const details = body.error?.details
		? Object.entries(body.error.details)
				.map(([field, problems]) => `${field}: ${formatDetail(problems)}`)
				.join('; ')
		: undefined;
	const link = actionLink(body);

	const hints: Record<string, string> = {
		unauthorized: 'Check the API key in your Juicer credential.',
		insufficient_credits:
			'Your Juicer API credit balance is too low for this request or for a publishing channel.',
		social_account_required: 'This platform needs a connected social account in Juicer.',
		feed_limit_reached: 'Your Juicer plan does not allow more feeds.',
		source_limit_reached: 'This feed has reached its source limit.',
		search_too_broad:
			'The search took too long. Pick fewer or smaller feeds, add an After/Before date range or use a more specific search text.',
		query_required: 'Enter the text to search for.',
		publishing_not_available:
			'Your Juicer plan has no publishing. Open the link to add a publishing pack or API credits.',
		pack_limit_reached:
			'Every publishing pack already holds a channel on this network. Open the link to add a pack.',
		network_not_available_with_packs:
			'Publishing packs do not include Pinterest, Google Business Profile, Snapchat, Telegram or Threads.',
		channel_frozen:
			'A channel is paused because no pack slot or credits pay for it. Add a pack or credits to bring it back.',
		channel_has_scheduled_posts:
			'This channel still has posts to go out. Delete or move them, or turn on Force to take them down and disconnect.',
		unknown_channel: 'A channel ID is not one of your account’s channels.',
		post_not_editable: 'Only a draft or a post still waiting for its time can be edited.',
		post_not_publishable: 'Only a post still waiting for its time can be published now.',
		post_not_deletable: 'The post is being sent right now, or was already removed.',
		channel_needs_reconnecting:
			'A channel lost its authorization. Open the reconnect link (or use Channel > Get Reconnect Link), then retry.',
		invalid_format: 'That content format does not exist on this network.',
		validation_failed: 'The network refused the post in a dry run; see the reasons per channel.',
		x_daily_cap_reached: 'X allows 50 posts in any 24 hours through the API.',
		idempotency_key_reused:
			'This Idempotency Key was already used for a different post. Leave the option empty to let the node pick one.',
		post_not_reschedulable:
			'Only posts still waiting for their time can be rescheduled or retried.',
		post_in_handoff:
			'The post is being handed to the networks right now. Try again in a few seconds.',
		supplier_error:
			'The publishing service did not release every channel. The channels it released were sent; the ones listed keep their scheduled time.',
	};

	const description = [
		hints[code],
		details,
		link ? `Fix it here: ${link}` : undefined,
		`Error code: ${code}`,
	]
		.filter(Boolean)
		.join(' ');

	return { message, description };
}

// Declarative routes set `ignoreHttpStatusErrors` so this runs first on every response
// and turns Juicer's error envelope into a readable n8n error with the fix link.
export async function throwOnJuicerError(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
	response: IN8nHttpFullResponse,
): Promise<INodeExecutionData[]> {
	if (response.statusCode < 400) return items;

	const body = (response.body ?? {}) as JuicerErrorBody;
	const { message, description } = describeJuicerError(body, response.statusCode);

	throw new NodeApiError(this.getNode(), body as JsonObject, {
		message,
		description,
		httpCode: String(response.statusCode),
	});
}

export async function juicerApiRequest(
	this: IHookFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	endpoint: string,
	body?: IDataObject,
	qs?: IDataObject,
): Promise<IDataObject> {
	const options: IHttpRequestOptions = {
		method,
		url: `${JUICER_API_BASE_URL}${endpoint}`,
		headers: { Accept: 'application/json', ...JUICER_CLIENT_HEADERS },
		qs,
		body,
		json: true,
	};

	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			'juicerApi',
			options,
		)) as IDataObject;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

const HANDOFF_RETRY_DELAYS_MS = [2000, 3000, 5000, 8000, 12000];

// For programmatic nodes: runs a request and turns Juicer's error envelope into a
// readable n8n error with the fix link, like throwOnJuicerError does for declarative routes.
export async function juicerApiRequestChecked(
	this: IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	endpoint: string,
	options: { body?: IDataObject; qs?: IDataObject; headers?: IDataObject; itemIndex?: number } = {},
): Promise<IDataObject> {
	const send = async () =>
		(await this.helpers.httpRequestWithAuthentication.call(this, 'juicerApi', {
			method,
			url: `${JUICER_API_BASE_URL}${endpoint}`,
			headers: { Accept: 'application/json', ...JUICER_CLIENT_HEADERS, ...options.headers },
			qs: options.qs,
			body: options.body,
			json: true,
			ignoreHttpStatusErrors: true,
			returnFullResponse: true,
		})) as IN8nHttpFullResponse;

	// A post is "in handoff" for a few seconds after it is created or scheduled, while it
	// is passed to the networks; Juicer answers 409 post_in_handoff until that settles. A
	// workflow that schedules and then edits, deletes or publishes the same post hits it
	// every time, so wait and resend instead of failing (about 30 seconds at most).
	let response = await send();
	for (const delayMs of HANDOFF_RETRY_DELAYS_MS) {
		const code = (response.body as JuicerErrorBody | undefined)?.error?.code;
		if (response.statusCode !== 409 || code !== 'post_in_handoff') break;
		await sleep(delayMs);
		response = await send();
	}

	if (response.statusCode >= 400) {
		const body = (response.body ?? {}) as JuicerErrorBody;
		const { message, description } = describeJuicerError(body, response.statusCode);
		throw new NodeApiError(this.getNode(), body as JsonObject, {
			message,
			description,
			httpCode: String(response.statusCode),
			itemIndex: options.itemIndex,
		});
	}

	return (response.body ?? {}) as IDataObject;
}
