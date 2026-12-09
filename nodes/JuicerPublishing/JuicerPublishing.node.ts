import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type ILoadOptionsFunctions,
	type INodeExecutionData,
	type INodePropertyOptions,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';
import { juicerApiRequestChecked } from '../Juicer/shared/transport';
import { channelProperties } from './resources/channel';
import { postProperties } from './resources/post';

type PublishingChannel = {
	id: string;
	network_name?: string;
	handle?: string;
	display_name?: string;
	account_type?: string;
	status?: string;
};

type ChannelSetting = {
	channelId?: string;
	format?: string;
	networkOptions?: string | IDataObject;
};

type MediaEntry = { url?: string; kind?: string };

function channelLabel(channel: PublishingChannel): string {
	const who = channel.display_name || channel.handle || channel.id;
	const type = channel.account_type ? `, ${channel.account_type}` : '';
	const warning =
		channel.status === 'frozen'
			? ' (paused, nothing pays for it)'
			: channel.status === 'needs_reconnecting'
				? ' (needs reconnecting)'
				: channel.status === 'expiring_soon'
					? ' (expiring soon)'
					: '';
	return `${channel.network_name ?? 'Channel'}: ${who}${type}${warning}`;
}

function toList(value: unknown): string[] {
	if (Array.isArray(value)) return value.map(String).filter(Boolean);
	if (typeof value === 'string') {
		return value
			.split(',')
			.map((entry) => entry.trim())
			.filter(Boolean);
	}
	return [];
}

function parseJsonObject(
	this: IExecuteFunctions,
	value: string | IDataObject | undefined,
	field: string,
	itemIndex: number,
): IDataObject | undefined {
	if (value === undefined || value === '') return undefined;
	if (typeof value === 'object') return value;
	try {
		const parsed = JSON.parse(value) as unknown;
		if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
			return parsed as IDataObject;
	} catch {
		// Falls through to the error below.
	}
	throw new NodeOperationError(this.getNode(), `${field} must be a JSON object`, {
		itemIndex,
		description: 'For example {"subreddit": "webdev"} for Reddit.',
	});
}

type ContentFields = {
	mediaUi?: { media?: MediaEntry[] };
	mediaUrls?: string;
	firstComment?: string;
	scheduledAt?: string;
	channelSettingsUi?: { settings?: ChannelSetting[] };
};

// Channel ids plus the per-channel settings, as the API's `channels` array. Channels named
// only in a setting are added too.
function buildChannels(
	this: IExecuteFunctions,
	channelIds: string[],
	settings: ChannelSetting[],
	i: number,
): IDataObject[] {
	const ids = [...channelIds];
	for (const setting of settings) {
		if (setting.channelId && !ids.includes(setting.channelId)) ids.push(setting.channelId);
	}

	return ids.map((id) => {
		const setting = settings.find((entry) => entry.channelId === id);
		const channel: IDataObject = { id };
		if (setting?.format) channel.format = setting.format;
		const networkOptions = parseJsonObject.call(
			this,
			setting?.networkOptions,
			'Network Options',
			i,
		);
		if (networkOptions) channel.network_options = networkOptions;
		return channel;
	});
}

function buildMedia(fields: ContentFields): IDataObject[] {
	const media: IDataObject[] = (fields.mediaUi?.media ?? [])
		.filter((entry) => entry.url)
		.map((entry) =>
			entry.kind && entry.kind !== 'auto'
				? { url: entry.url, kind: entry.kind }
				: { url: entry.url },
		);
	for (const url of toList(fields.mediaUrls)) media.push({ url });
	return media;
}

function buildPostBody(this: IExecuteFunctions, i: number): IDataObject {
	const text = this.getNodeParameter('text', i, '') as string;
	const additional = this.getNodeParameter('additionalFields', i, {}) as ContentFields & {
		saveAsDraft?: boolean;
	};

	const channels = buildChannels.call(
		this,
		toList(this.getNodeParameter('channelIds', i)),
		additional.channelSettingsUi?.settings ?? [],
		i,
	);
	if (channels.length === 0) {
		throw new NodeOperationError(this.getNode(), 'Pick at least one channel to post to', {
			itemIndex: i,
		});
	}

	const media = buildMedia(additional);
	if (!text && media.length === 0) {
		throw new NodeOperationError(this.getNode(), 'A post needs text, media or both', {
			itemIndex: i,
		});
	}

	const body: IDataObject = { channels };
	if (text) body.text = text;
	if (media.length > 0) body.media = media;
	if (additional.firstComment) body.first_comment = additional.firstComment;
	if (additional.scheduledAt) body.scheduled_at = new Date(additional.scheduledAt).toISOString();
	if (additional.saveAsDraft) body.status = 'draft';
	return body;
}

// PATCH body: only the fields set in Update Fields. Media and channels replace the post's own.
function buildUpdateBody(this: IExecuteFunctions, i: number): IDataObject {
	const fields = this.getNodeParameter('updateFields', i, {}) as ContentFields & {
		text?: string;
		channelIds?: string[] | string;
		status?: string;
	};

	const body: IDataObject = {};
	if (fields.text !== undefined) body.text = fields.text;
	if (fields.firstComment !== undefined) body.first_comment = fields.firstComment;
	if (fields.scheduledAt) body.scheduled_at = new Date(fields.scheduledAt).toISOString();
	if (fields.status) body.status = fields.status;
	if (fields.mediaUi !== undefined || fields.mediaUrls !== undefined)
		body.media = buildMedia(fields);

	const channelIds = toList(fields.channelIds);
	const settings = fields.channelSettingsUi?.settings ?? [];
	if (channelIds.length > 0 || settings.length > 0) {
		body.channels = buildChannels.call(this, channelIds, settings, i);
	}

	if (Object.keys(body).length === 0) {
		throw new NodeOperationError(this.getNode(), 'Add at least one field to change', {
			itemIndex: i,
			description: 'Use Update Fields to set the new text, media, channels, time or status.',
		});
	}
	return body;
}

// A key that stays the same when n8n retries this item in the same execution (Retry On
// Fail), so a retried create can never publish twice, and differs between executions.
function defaultIdempotencyKey(this: IExecuteFunctions, i: number): string {
	return `n8n-${this.getExecutionId()}-${this.getNode().id}-${i}`;
}

export class JuicerPublishing implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Juicer Publishing',
		name: 'juicerPublishing',
		icon: { light: 'file:../../icons/juicer.svg', dark: 'file:../../icons/juicer.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description:
			'Publish, schedule and edit posts on Instagram, Facebook, LinkedIn, TikTok, X, YouTube and more with Juicer',
		defaults: {
			name: 'Juicer Publishing',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'juicerApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Post',
						value: 'post',
						description: 'A post sent to one or more channels, now or later',
					},
					{
						name: 'Channel',
						value: 'channel',
						description: 'A social account connected to Juicer for publishing',
					},
				],
				default: 'post',
			},
			...postProperties,
			...channelProperties,
		],
	};

	methods = {
		loadOptions: {
			async getChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const response = await juicerApiRequestChecked.call(this, 'GET', '/publishing/channels');
				const channels = (response.data ?? []) as PublishingChannel[];
				return channels.map((channel) => ({
					name: channelLabel(channel),
					value: channel.id,
				}));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const results = await runOperation.call(this, resource, operation, i);
				returnData.push(...results.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				// API errors already carry Juicer's message, hint and fix link; keep them as they are.
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error.errorResponse ?? {}, {
						message: error.message,
						description: error.description ?? undefined,
						httpCode: error.httpCode ?? undefined,
						itemIndex: i,
					});
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}

async function runOperation(
	this: IExecuteFunctions,
	resource: string,
	operation: string,
	i: number,
): Promise<IDataObject[]> {
	const request = (
		method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
		endpoint: string,
		options: { body?: IDataObject; qs?: IDataObject; headers?: IDataObject } = {},
	) => juicerApiRequestChecked.call(this, method, endpoint, { ...options, itemIndex: i });

	const id = (name: string) =>
		encodeURIComponent((this.getNodeParameter(name, i) as string).trim());

	if (resource === 'post') {
		switch (operation) {
			case 'create': {
				const options = this.getNodeParameter('options', i, {}) as { idempotencyKey?: string };
				const response = await request('POST', '/publishing/posts', {
					body: buildPostBody.call(this, i),
					headers: {
						'Content-Type': 'application/json',
						'Idempotency-Key': options.idempotencyKey || defaultIdempotencyKey.call(this, i),
					},
				});
				const post = (response.data ?? {}) as IDataObject;
				const meta = response.meta as IDataObject | undefined;
				return [meta?.replayed ? { ...post, replayed: true } : post];
			}
			case 'get':
				return [(await request('GET', `/publishing/posts/${id('postId')}`)).data as IDataObject];
			case 'getAll': {
				const returnAll = this.getNodeParameter('returnAll', i) as boolean;
				const limit = returnAll ? Infinity : (this.getNodeParameter('limit', i) as number);
				const filters = this.getNodeParameter('filters', i, {}) as { status?: string };
				const posts: IDataObject[] = [];
				let page = 1;
				let totalPages = 1;
				do {
					const response = await request('GET', '/publishing/posts', {
						qs: { page, per_page: 100, ...(filters.status ? { status: filters.status } : {}) },
					});
					posts.push(...((response.data ?? []) as IDataObject[]));
					totalPages = ((response.meta as IDataObject | undefined)?.total_pages as number) ?? 1;
					page += 1;
				} while (page <= totalPages && posts.length < limit);
				return posts.slice(0, limit);
			}
			case 'update': {
				const response = await request('PATCH', `/publishing/posts/${id('postId')}`, {
					body: buildUpdateBody.call(this, i),
					headers: { 'Content-Type': 'application/json' },
				});
				return [response.data as IDataObject];
			}
			case 'publishNow':
				return [
					(await request('POST', `/publishing/posts/${id('postId')}/publish`)).data as IDataObject,
				];
			case 'delete': {
				const postId = (this.getNodeParameter('postId', i) as string).trim();
				await request('DELETE', `/publishing/posts/${encodeURIComponent(postId)}`);
				return [{ id: postId, deleted: true }];
			}
			case 'retry':
				return [
					(await request('POST', `/publishing/posts/${id('postId')}/retry`)).data as IDataObject,
				];
			case 'getAnalytics':
				return [
					(await request('GET', `/publishing/posts/${id('postId')}/analytics`)).data as IDataObject,
				];
		}
	}

	if (resource === 'channel') {
		switch (operation) {
			case 'getAll': {
				const response = await request('GET', '/publishing/channels');
				return (response.data ?? []) as IDataObject[];
			}
			case 'getConnectLink': {
				const network = this.getNodeParameter('network', i) as string;
				const redirectUrl = this.getNodeParameter('redirectUrl', i, '') as string;
				const response = await request('POST', '/publishing/channels/connect_url', {
					body: { network, ...(redirectUrl ? { redirect_url: redirectUrl } : {}) },
					headers: { 'Content-Type': 'application/json' },
				});
				return [response.data as IDataObject];
			}
			case 'getReconnectLink': {
				const redirectUrl = this.getNodeParameter('redirectUrl', i, '') as string;
				const response = await request(
					'POST',
					`/publishing/channels/${id('channelId')}/reconnect_url`,
					{
						body: redirectUrl ? { redirect_url: redirectUrl } : {},
						headers: { 'Content-Type': 'application/json' },
					},
				);
				return [response.data as IDataObject];
			}
			case 'disconnect': {
				const channelId = (this.getNodeParameter('channelId', i) as string).trim();
				const options = this.getNodeParameter('disconnectOptions', i, {}) as { force?: boolean };
				await request('DELETE', `/publishing/channels/${encodeURIComponent(channelId)}`, {
					qs: options.force ? { force: true } : undefined,
				});
				return [{ id: channelId, disconnected: true }];
			}
		}
	}

	throw new NodeOperationError(
		this.getNode(),
		`Unknown operation "${operation}" for resource "${resource}"`,
		{ itemIndex: i },
	);
}
