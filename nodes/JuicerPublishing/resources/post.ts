import type { INodeProperties } from 'n8n-workflow';

const show = (operation: string[]) => ({ show: { resource: ['post'], operation } });

export const postProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['post'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create a post',
				description: 'Publish now or schedule a post to one or more channels',
			},
			{
				name: 'Delete',
				value: 'delete',
				action: 'Delete a post',
				description:
					'Cancel a scheduled post, or take a published one down where the network allows it',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a post',
				description: 'Get a post with its status and link on each channel',
			},
			{
				name: 'Get Analytics',
				value: 'getAnalytics',
				action: 'Get a post s analytics',
				description: 'Likes, comments, shares and views per channel',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many posts',
				description: 'List posts made through the API, newest first',
			},
			{
				name: 'Reschedule',
				value: 'reschedule',
				action: 'Reschedule a post',
				description: 'Move a post that is still waiting for its time',
			},
			{
				name: 'Retry',
				value: 'retry',
				action: 'Retry a failed post',
				description: 'Send a failed post again to the channels where it failed',
			},
		],
		default: 'create',
	},

	// ── Create ─────────────────────────────────────────────────────
	{
		displayName:
			'Channels are social accounts connected for publishing through the API. Connect one with Channel > Get Connect Link. Accounts connected in the Juicer dashboard are not listed here.',
		name: 'channelsNotice',
		type: 'notice',
		default: '',
		displayOptions: show(['create']),
	},
	{
		displayName: 'Channel Names or IDs',
		name: 'channelIds',
		type: 'multiOptions',
		typeOptions: { loadOptionsMethod: 'getChannels' },
		required: true,
		default: [],
		description:
			'The channels to post to. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: show(['create']),
	},
	{
		displayName: 'Text',
		name: 'text',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		description: 'The post text. A post needs text, media or both.',
		displayOptions: show(['create']),
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show(['create']),
		options: [
			{
				displayName: 'Channel Settings',
				name: 'channelSettingsUi',
				type: 'fixedCollection',
				placeholder: 'Add Channel Setting',
				typeOptions: { multipleValues: true },
				default: {},
				description:
					'Per-channel format or network options, e.g. post as an Instagram Reel or to a subreddit',
				options: [
					{
						displayName: 'Setting',
						name: 'settings',
						values: [
							{
								displayName: 'Channel Name or ID',
								name: 'channelId',
								type: 'options',
								typeOptions: { loadOptionsMethod: 'getChannels' },
								default: '',
								description:
									'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
							},
							{
								displayName: 'Format',
								name: 'format',
								type: 'options',
								options: [
									{ name: 'Default', value: '' },
									{ name: 'Reel (Instagram, Facebook)', value: 'Reel' },
									{ name: 'Short (YouTube)', value: 'Short' },
									{ name: 'Story (Instagram, Facebook)', value: 'Story' },
									{ name: 'Thread (X)', value: 'Thread' },
								],
								default: '',
								description: 'The content format, on networks that have more than one',
							},
							{
								displayName: 'Network Options',
								name: 'networkOptions',
								type: 'json',
								default: '',
								placeholder: '{"subreddit": "webdev"}',
								description:
									'The network’s own options as JSON, e.g. {"subreddit": "webdev"} for Reddit or {"boardId": "…"} for Pinterest',
							},
						],
					},
				],
			},
			{
				displayName: 'First Comment',
				name: 'firstComment',
				type: 'string',
				default: '',
				description: 'A comment added under the post once it is live',
			},
			{
				displayName: 'Media',
				name: 'mediaUi',
				type: 'fixedCollection',
				placeholder: 'Add Media',
				typeOptions: { multipleValues: true },
				default: {},
				options: [
					{
						displayName: 'Media',
						name: 'media',
						values: [
							{
								displayName: 'URL',
								name: 'url',
								type: 'string',
								default: '',
								placeholder: 'https://example.com/photo.jpg',
								description:
									'A public http(s) URL. Juicer does not copy the file, so it must stay reachable until the post is live.',
							},
							{
								displayName: 'Kind',
								name: 'kind',
								type: 'options',
								options: [
									{ name: 'From URL Extension', value: 'auto' },
									{ name: 'Image', value: 'image' },
									{ name: 'Video', value: 'video' },
								],
								default: 'auto',
							},
						],
					},
				],
			},
			{
				displayName: 'Media URLs',
				name: 'mediaUrls',
				type: 'string',
				default: '',
				placeholder: 'https://example.com/a.jpg, https://example.com/b.mp4',
				description:
					'Comma-separated public media URLs, or an expression returning a list. The kind is read from each URL’s extension.',
			},
			{
				displayName: 'Schedule For',
				name: 'scheduledAt',
				type: 'dateTime',
				default: '',
				description: 'When to publish. Leave empty to publish now.',
			},
		],
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show(['create']),
		options: [
			{
				displayName: 'Idempotency Key',
				name: 'idempotencyKey',
				type: 'string',
				default: '',
				description:
					'A unique key per post, so a repeated request never publishes twice. Leave empty: the node uses one per execution and item, which also covers Retry On Fail.',
			},
		],
	},

	// ── Get, Delete, Retry, Get Analytics, Reschedule ──────────────
	{
		displayName: 'Post ID',
		name: 'postId',
		type: 'string',
		required: true,
		default: '',
		description: 'The ID returned when the post was created',
		displayOptions: show(['delete', 'get', 'getAnalytics', 'reschedule', 'retry']),
	},
	{
		displayName: 'Schedule For',
		name: 'scheduledAt',
		type: 'dateTime',
		required: true,
		default: '',
		description: 'The new time, in the future',
		displayOptions: show(['reschedule']),
	},

	// ── Get Many ───────────────────────────────────────────────────
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		displayOptions: show(['getAll']),
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1 },
		description: 'Max number of results to return',
		displayOptions: { show: { resource: ['post'], operation: ['getAll'], returnAll: [false] } },
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show(['getAll']),
		options: [
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{ name: 'Failed', value: 'failed' },
					{ name: 'Published', value: 'published' },
					{ name: 'Publishing', value: 'publishing' },
					{ name: 'Removed', value: 'removed' },
					{ name: 'Scheduled', value: 'scheduled' },
				],
				default: 'scheduled',
			},
		],
	},
];
