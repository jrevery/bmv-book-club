const {
    SlashCommandBuilder,
    MessageFlags,
    PermissionFlagsBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ComponentType,
} = require('discord.js');
const db = require('../../db');
const { areSuggestionsClosed, setSuggestionsClosed } = require('../../state');
 
// Only suggestions with at least one vote are counted. Lowest total wins.
// Ties go to the earliest suggestion.
const getTopTwo = db.prepare(`
    SELECT s.id, s.user_id, s.title, s.link, SUM(v.value) AS total
    FROM suggestions s
    JOIN votes v ON v.suggestion_id = s.id
    GROUP BY s.id
    ORDER BY total ASC, s.id ASC
    LIMIT 2
`);
const insertWinner = db.prepare('INSERT INTO winners (user_id, date, link) VALUES (?, ?, ?)');
const clearVotes = db.prepare('DELETE FROM votes');
const clearSuggestions = db.prepare('DELETE FROM suggestions');
const clearOtherSuggestions = db.prepare('DELETE FROM suggestions WHERE id NOT IN (?, ?)');
 
const finishElection = db.transaction((winner) => {
    insertWinner.run(winner.user_id, new Date().toISOString(), winner.link);
    clearVotes.run();
    clearSuggestions.run();
    setSuggestionsClosed(false);
});
 
// Suggestions stay closed during a run-off.
const startRunoff = db.transaction((first, second) => {
    clearVotes.run();
    clearOtherSuggestions.run(first.id, second.id);
});
 
module.exports = {
    data: new SlashCommandBuilder()
        .setName('endelection')
        .setDescription('Ends the election and announces the winning book')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
 
    async execute(interaction) {
        if (!areSuggestionsClosed()) {
            return interaction.reply({ content: 'Close suggestions first with `/closesuggestions`.', flags: MessageFlags.Ephemeral });
        }
 
        const top = getTopTwo.all();
 
        if (top.length === 0) {
            return interaction.reply({ content: 'No votes have been cast.', flags: MessageFlags.Ephemeral });
        }
 
        // Only one ranked book: no run-off possible.
        if (top.length === 1) {
            finishElection(top[0]);
            await interaction.reply({ content: 'Election ended.', flags: MessageFlags.Ephemeral });
            return interaction.channel.send(`Voting has ended, the winner is: **${top[0].title}** – ${top[0].link}`);
        }
 
        const [first, second] = top;
        const buttons = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('runoff_yes').setLabel('Run-off').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('runoff_no').setLabel('Declare winner').setStyle(ButtonStyle.Secondary),
        );
 
        await interaction.reply({
            content:
                `Top two:\n` +
                `1. ${first.title} – <${first.link}> (score: ${first.total})\n` +
                `2. ${second.title} – <${second.link}> (score: ${second.total})\n\n` +
                `Hold a run-off between these two?`,
            components: [buttons],
            flags: MessageFlags.Ephemeral,
        });
        const message = await interaction.fetchReply();
 
        let choice;
        try {
            choice = await message.awaitMessageComponent({
                componentType: ComponentType.Button,
                filter: (i) => i.user.id === interaction.user.id,
                time: 60_000,
            });
        } catch {
            return interaction.editReply({ content: 'Timed out. Nothing changed.', components: [] });
        }
 
        if (choice.customId === 'runoff_yes') {
            startRunoff(first, second);
            await choice.update({ content: 'Run-off started.', components: [] });
            return interaction.channel.send(
                `**Run-off!** The top two books are:\n1. **${first.title}** – ${first.link}\n2. **${second.title}** – ${second.link}\nUse \`/vote\` to rank them.`,
            );
        }
 
        finishElection(first);
        await choice.update({ content: 'Election ended.', components: [] });
        await interaction.channel.send(`Voting has ended, the winner is: **${first.title}** – ${first.link}`);
    },
};
 