import { Client, GatewayIntentBits, Partials, Collection, ButtonStyle, ActionRowBuilder, ButtonBuilder, Events, PermissionsBitField, REST, Routes, SlashCommandBuilder } from 'discord.js';
import fs from 'fs';

const TOKEN = process.env.DISCORD_BOT_TOKEN;
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;

const dataFile = './data.json';
let data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ]
});

client.commands = new Collection();

// ---- Register commands ----
const commands = [
    new SlashCommandBuilder()
        .setName('setchannel')
        .setDescription('Select nickname request channel')
        .addChannelOption(option => option.setName('channel').setDescription('Channel').setRequired(true)),

    new SlashCommandBuilder()
        .setName('mode')
        .setDescription('Switch mode')
        .addStringOption(option => option.setName('type').setDescription('auto / approval').setRequired(true)),

    new SlashCommandBuilder()
        .setName('reset')
        .setDescription('Reset your nickname')
].map(cmd => cmd.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);
await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });

// ---- Bot ready ----
client.once(Events.ClientReady, () => {
    console.log(`${client.user.tag} is online!`);
});

// ---- Handle Slash Commands ----
client.on(Events.InteractionCreate, async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName } = interaction;

    if (commandName === 'setchannel') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageNicknames))
            return interaction.reply({ content: '<:2_no_wrong:1439893245130838047> You cannot use this command.', ephemeral: true });

        const channel = interaction.options.getChannel('channel');
        data.channelId = channel.id;
        fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
        interaction.reply(`<:1_yes_correct:1439893200981721140> Nickname request channel set to ${channel}`);
    }

    if (commandName === 'mode') {
        if (!interaction.member.permissions.has(PermissionsBitField.Flags.ManageNicknames))
            return interaction.reply({ content: '<:2_no_wrong:1439893245130838047> You cannot use this command.', ephemeral: true });

        const type = interaction.options.getString('type').toLowerCase();
        if (!['auto','approval'].includes(type)) 
            return interaction.reply({ content: '<:2_no_wrong:1439893245130838047> Mode must be auto or approval', ephemeral: true });

        data.mode = type;
        fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
        interaction.reply(`<:1_yes_correct:1439893200981721140> Mode set to **${type}**`);
    }

    if (commandName === 'reset') {
        try {
            await interaction.member.setNickname(null);
            interaction.reply('<:1_yes_correct:1439893200981721140> Your nickname has been reset!');
        } catch {
            interaction.reply('<:2_no_wrong:1439893245130838047> Could not reset your nickname.');
        }
    }
});

// ---- Handle messages for nickname requests ----
client.on(Events.MessageCreate, async msg => {
    if (msg.author.bot) return;
    if (!data.channelId || msg.channel.id !== data.channelId) return;

    const nickname = msg.content.trim();
    if (nickname.toLowerCase() === 'reset') {
        await msg.member.setNickname(null);
        return msg.reply('<:1_yes_correct:1439893200981721140> Your nickname has been reset!');
    }

    if (data.mode === 'auto') {
        try {
            await msg.member.setNickname(nickname);
            msg.reply(`<:1_yes_correct:1439893200981721140> Your nickname has been changed to **${nickname}**`);
        } catch {
            msg.reply('<:2_no_wrong:1439893245130838047> Failed to change nickname.');
        }
    } else if (data.mode === 'approval') {
        const approveBtn = new ButtonBuilder()
            .setCustomId(`approve_${msg.author.id}`)
            .setLabel('Approve')
            .setStyle(ButtonStyle.Success);

        const rejectBtn = new ButtonBuilder()
            .setCustomId(`reject_${msg.author.id}`)
            .setLabel('Reject')
            .setStyle(ButtonStyle.Danger);

        const row = new ActionRowBuilder().addComponents(approveBtn, rejectBtn);

        const requestMsg = await msg.channel.send({
            content: `**Nickname Request:**
User: ${msg.author}
Nickname: "${nickname}"`,
            components: [row]
        });

        const filter = i => i.user.id !== msg.author.id;
        const collector = requestMsg.createMessageComponentCollector({ filter, time: 3600000 });

        collector.on('collect', async i => {
            if (!i.member.permissions.has(PermissionsBitField.Flags.ManageNicknames)) {
                return i.reply({ content: '<:2_no_wrong:1439893245130838047> You cannot approve/reject.', ephemeral: true });
            }

            if (i.customId === `approve_${msg.author.id}`) {
                try {
                    await msg.member.setNickname(nickname);
                    await i.update({ content: `<:1_yes_correct:1439893200981721140> ${msg.author} nickname approved: **${nickname}**`, components: [] });
                } catch {
                    await i.update({ content: '<:2_no_wrong:1439893245130838047> Failed to change nickname.', components: [] });
                }
            } else if (i.customId === `reject_${msg.author.id}`) {
                await i.update({ content: `<:2_no_wrong:1439893245130838047> ${msg.author} nickname request rejected.`, components: [] });
            }
            collector.stop();
        });
    }
});

client.login(TOKEN);
