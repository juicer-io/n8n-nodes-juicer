import type { INodeProperties } from 'n8n-workflow';

// Content fields offered by both Create (Additional Fields) and Edit (Update Fields).
const channelSettingsField: INodeProperties = {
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
};

const firstCommentField: INodeProperties = {
	displayName: 'First Comment',
	name: 'firstComment',
	type: 'string',
	default: '',
	description: 'A comment added under the post once it is live',
};

const mediaField: INodeProperties = {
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
};

const mediaUrlsField: INodeProperties = {
	displayName: 'Media URLs',
	name: 'mediaUrls',
	type: 'string',
	default: '',
	placeholder: 'https://example.com/a.jpg, https://example.com/b.mp4',
	description:
		'Comma-separated public media URLs, or an expression returning a list. The kind is read from each URL’s extension.',
};

const scheduleForField: INodeProperties = {
	displayName: 'Schedule For',
	name: 'scheduledAt',
	type: 'dateTime',
	default: '',
	description: 'When to publish. Leave empty to publish now.',
};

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
				name: 'Edit',
				value: 'update',
				action: 'Edit a post',
				description:
					'Change the text, media, channels or time of a draft or a scheduled post, or turn it back into a draft',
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
				description: 'List posts, newest first, filtered by status',
			},
			{
				name: 'Publish Now',
				value: 'publishNow',
				action: 'Publish a scheduled post now',
				description: 'Send a scheduled post now instead of at its time',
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
			'Channels are the social accounts connected to Juicer for publishing, in the dashboard or with Channel > Get Connect Link.',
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
			channelSettingsField,
			firstCommentField,
			mediaField,
			mediaUrlsField,
			{
				displayName: 'Save as Draft',
				name: 'saveAsDraft',
				type: 'boolean',
				default: false,
				description:
					'Whether to store the post as a draft without sending it. Finish it in the Juicer dashboard or with Edit.',
			},
			scheduleForField,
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

	// ── Get, Edit, Delete, Publish Now, Retry, Get Analytics ───────
	{
		displayName: 'Post ID',
		name: 'postId',
		type: 'string',
		required: true,
		default: '',
		description: 'The ID returned when the post was created',
		displayOptions: show(['delete', 'get', 'getAnalytics', 'publishNow', 'retry', 'update']),
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		description:
			'Only the fields set here change. Media and channels replace the post’s own. A post waiting at the networks is withdrawn and sent again with the change.',
		displayOptions: show(['update']),
		options: [
			{
				displayName: 'Channel Names or IDs',
				name: 'channelIds',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getChannels' },
				default: [],
				description:
					'The channels the post goes to, replacing the current ones. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			channelSettingsField,
			firstCommentField,
			mediaField,
			mediaUrlsField,
			scheduleForField,
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: [
					{
						name: 'Draft',
						value: 'draft',
						description: 'Pull the post back without sending it',
					},
					{
						name: 'Scheduled',
						value: 'scheduled',
						description: 'Schedule a draft. Set Schedule For too.',
					},
				],
				default: 'scheduled',
			},
			{
				displayName: 'Text',
				name: 'text',
				type: 'string',
				typeOptions: { rows: 4 },
				default: '',
			},
		],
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
					{ name: 'Draft', value: 'draft' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Published', value: 'published' },
					{ name: 'Publishing', value: 'publishing' },
					{ name: 'Removed', value: 'removed' },
					{ name: 'Scheduled', value: 'scheduled' },
					{ name: 'Waiting for Approval', value: 'submitted' },
				],
				default: 'scheduled',
			},
		],
	},
];
