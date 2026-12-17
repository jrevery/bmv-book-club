const { SlashCommandBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const { areSuggestionsClosed, setSuggestionsClosed } = require('../../state');
 
module.exports = {
    data: new SlashCommandBuilder()
        .setName('closesuggestions')
        .setDescription('Closes suggestions and opens voting')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
 
    async execute(interaction) {
        if (areSuggestionsClosed()) {
            return interaction.reply({ content: 'Suggestions are already closed.', flags: MessageFlags.Ephemeral });
        }
 
        setSuggestionsClosed(true);
 
        await interaction.reply({ content: 'Suggestions closed.', flags: MessageFlags.Ephemeral });
        await interaction.channel.send('Suggestions are now closed. Use `/vote` to rank the books.');
    },
};
 