import type { INodeProperties } from 'n8n-workflow';

const show = (operation: string[]) => ({ show: { resource: ['channel'], operation } });

export const channelProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['channel'] } },
		options: [
			{
				name: 'Disconnect',
				value: 'disconnect',
				action: 'Disconnect a channel',
				description: 'Remove a connected channel so it can no longer be posted to',
			},
			{
				name: 'Get Connect Link',
				value: 'getConnectLink',
				action: 'Get a link to connect a channel',
				description:
					'A link where the account owner signs in to the network and authorizes Juicer. Expires after about 30 minutes.',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many channels',
				description: 'List the connected channels with their status and when they expire',
			},
			{
				name: 'Get Reconnect Link',
				value: 'getReconnectLink',
				action: 'Get a link to reconnect a channel',
				description: 'A link to renew a channel whose authorization expired or is about to',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Network',
		name: 'network',
		type: 'options',
		required: true,
		options: [
			{ name: 'Bluesky', value: 'bluesky' },
			{ name: 'Facebook', value: 'facebook' },
			{ name: 'Google Business Profile', value: 'gmb' },
			{ name: 'Instagram', value: 'instagram' },
			{ name: 'LinkedIn', value: 'linkedin' },
			{ name: 'Pinterest', value: 'pinterest' },
			{ name: 'Reddit', value: 'reddit' },
			{ name: 'Snapchat', value: 'snapchat' },
			{ name: 'Telegram', value: 'telegram' },
			{ name: 'Threads', value: 'threads' },
			{ name: 'TikTok', value: 'tiktok' },
			{ name: 'X (Twitter)', value: 'twitter' },
			{ name: 'YouTube', value: 'youtube' },
		],
		default: 'instagram',
		displayOptions: show(['getConnectLink']),
	},
	{
		displayName: 'Redirect URL',
		name: 'redirectUrl',
		type: 'string',
		default: '',
		placeholder: 'https://example.com/connected',
		description:
			'Where the account owner lands after authorizing. Leave empty for a Juicer page that says the channel is connected.',
		displayOptions: show(['getConnectLink', 'getReconnectLink']),
	},
	{
		displayName:
			'A new channel takes a slot in one of your publishing packs, or costs 30 API credits a month on a Free or Trial account with a paid API plan. Without a slot or credits the node fails with a link to add them.',
		name: 'billingNotice',
		type: 'notice',
		default: '',
		displayOptions: show(['getConnectLink']),
	},
	{
		displayName: 'Channel Name or ID',
		name: 'channelId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getChannels' },
		required: true,
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		displayOptions: show(['disconnect', 'getReconnectLink']),
	},
	{
		displayName: 'Options',
		name: 'disconnectOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show(['disconnect']),
		options: [
			{
				displayName: 'Force',
				name: 'force',
				type: 'boolean',
				default: false,
				description:
					'Whether to take down the posts still to go out on this channel and disconnect anyway. Without it, a channel with scheduled posts is not disconnected.',
			},
		],
	},
];
