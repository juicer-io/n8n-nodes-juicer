import {
	NodeConnectionTypes,
	type IDataObject,
	type INodeExecutionData,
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

export class JuicerTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Juicer Trigger',
		name: 'juicerTrigger',
		icon: { light: 'file:../../icons/juicer.svg', dark: 'file:../../icons/juicer.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{ $parameter["events"].join(", ") }}',
		description:
			'Starts the workflow when Juicer finds new posts or a connected account needs attention',
		defaults: {
			name: 'Juicer Trigger',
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
						name: 'New Posts',
						value: 'post.created',
						description: 'A sync found new posts in one of your feeds',
					},
					{
						name: 'Social Account Expired',
						value: 'social_account.expired',
						description: 'A connected social account stopped working and must be reconnected',
					},
					{
						name: 'Social Account Expiring',
						value: 'social_account.expiring',
						description: 'A connected social account expires within five days',
					},
				],
				default: ['post.created'],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Feed IDs',
						name: 'feedIds',
						type: 'string',
						default: '',
						placeholder: 'e.g. 12345,67890',
						description:
							'Comma-separated feed IDs. Only new posts from these feeds start the workflow. Leave empty for all feeds.',
					},
					{
						displayName: 'Split Posts',
						name: 'splitPosts',
						type: 'boolean',
						default: true,
						description:
							'Whether each new post becomes its own item. Turn off to get one item per sync with all posts in a list.',
					},
				],
			},
		],
	};

	webhookMethods = juicerWebhookMethods;

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		if (!(await verifyJuicerDelivery.call(this))) return { noWebhookResponse: true };

		const body = this.getBodyData() as unknown as DeliveryBody;
		const events = this.getNodeParameter('events') as string[];
		const options = this.getNodeParameter('options', {}) as {
			feedIds?: string;
			splitPosts?: boolean;
		};
		const isTest = body.data?.test === true;

		if (!isTest && !events.includes(body.event)) return { webhookResponse: 'ignored' };

		if (!isTest && body.event === 'post.created' && options.feedIds) {
			const feedIds = options.feedIds.split(',').map((id) => id.trim());
			const feedId = String((body.data.feed as IDataObject | undefined)?.id ?? '');
			if (!feedIds.includes(feedId)) return { webhookResponse: 'ignored' };
		}

		const splitPosts = options.splitPosts ?? true;
		const posts = body.data?.posts;

		if (!isTest && body.event === 'post.created' && splitPosts && Array.isArray(posts)) {
			const items: INodeExecutionData[] = (posts as IDataObject[]).map((post) => ({
				json: {
					...post,
					feed: body.data.feed,
					source: body.data.source,
					juicer_event_id: body.id,
					juicer_event: body.event,
					occurred_at: body.occurred_at,
				},
			}));
			if (items.length === 0) return { webhookResponse: 'ignored' };
			return { workflowData: [items] };
		}

		return { workflowData: [[{ json: body as unknown as IDataObject }]] };
	}
}
