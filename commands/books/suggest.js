const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const db = require('../../db');
const { areSuggestionsClosed } = require('../../state');

const upsertSuggestion = db.prepare(`
    INSERT INTO suggestions (user_id, link) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET link = excluded.link
`);

module.exports = {
    data: new SlashCommandBuilder()
        .setName('suggest')
        .setDescription('Anonymously suggest a book')
        .addStringOption((option) => option.setName('link').setDescription('Link to the book').setRequired(true)),

    async execute(interaction) {
        if (areSuggestionsClosed()) {
            return interaction.reply({ content: 'Suggestions are closed.', flags: MessageFlags.Ephemeral });
        }

        const link = interaction.options.getString('link').trim();

        try {
            const url = new URL(link);
            if (!['http:', 'https:'].includes(url.protocol)) throw new Error('bad protocol');
        } catch {
            return interaction.reply({ content: 'That is not a valid link.', flags: MessageFlags.Ephemeral });
        }

        upsertSuggestion.run(interaction.user.id, link);

        await interaction.reply({ content: 'Suggestion saved!', flags: MessageFlags.Ephemeral });
        await interaction.channel.send(`New book suggestion: ${link}`);
    },
};