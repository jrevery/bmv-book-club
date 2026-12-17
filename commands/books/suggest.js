const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const db = require('../../db');
const { areSuggestionsClosed } = require('../../state');

const upsertSuggestion = db.prepare(`
    INSERT INTO suggestions (user_id, title, link) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET title = excluded.title, link = excluded.link
`);

module.exports = {
    data: new SlashCommandBuilder()
        .setName('suggest')
        .setDescription('Anonymously suggest a book')
        .addStringOption((option) =>
            option.setName('title').setDescription('Title of the book').setRequired(true).setMaxLength(100),
        )
        .addStringOption((option) => option.setName('link').setDescription('Link to the book').setRequired(true)),

    async execute(interaction) {
        if (areSuggestionsClosed()) {
            return interaction.reply({ content: 'Suggestions are closed.', flags: MessageFlags.Ephemeral });
        }

        const title = interaction.options.getString('title').trim();
        const link = interaction.options.getString('link').trim();

        try {
            const url = new URL(link);
            if (!['http:', 'https:'].includes(url.protocol)) throw new Error('bad protocol');
        } catch {
            return interaction.reply({ content: 'That is not a valid link.', flags: MessageFlags.Ephemeral });
        }

        upsertSuggestion.run(interaction.user.id, title, link);

        // The confirmation is ephemeral. The public post uses channel.send,
        // because a public interaction reply would show who ran the command.
        await interaction.reply({ content: 'Suggestion saved!', flags: MessageFlags.Ephemeral });
        await interaction.channel.send(`Someone suggested: **${title}** – ${link}`);
    },
};