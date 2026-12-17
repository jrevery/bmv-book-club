const {
    SlashCommandBuilder,
    MessageFlags,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ComponentType,
} = require('discord.js');
const db = require('../../db');
const { areSuggestionsClosed } = require('../../state');
 
const getSuggestions = db.prepare('SELECT id, title, link FROM suggestions ORDER BY id');
const upsertVote = db.prepare(`
    INSERT INTO votes (voter_id, suggestion_id, value) VALUES (?, ?, ?)
    ON CONFLICT(voter_id, suggestion_id) DO UPDATE SET value = excluded.value
`);
const deleteVotes = db.prepare('DELETE FROM votes WHERE voter_id = ?');
 
// Overwrites all of this user's previous values in one transaction.
const saveVote = db.transaction((voterId, rankedIds) => {
    deleteVotes.run(voterId);
    rankedIds.forEach((suggestionId, index) => upsertVote.run(voterId, suggestionId, index + 1));
});
 
function render(all, remaining, picks) {
    const list = all.map((s) => `${s.number}. ${s.title} – <${s.link}>`).join('\n');
 
    const menu = new StringSelectMenuBuilder()
        .setCustomId('vote_rank')
        .setPlaceholder(`Pick your #${picks.length + 1} choice`)
        .addOptions(
            remaining.map((s) => ({
                label: `${s.number}. ${s.title}`.slice(0, 100),
                description: s.link.slice(0, 100),
                value: String(s.id),
            })),
        );
 
    return {
        content: `Rank the books. 1 is best.\n\n${list}\n\nPick your **#${picks.length + 1}** choice:`,
        components: [new ActionRowBuilder().addComponents(menu)],
    };
}
 
module.exports = {
    data: new SlashCommandBuilder().setName('vote').setDescription('Rank the suggested books'),
 
    async execute(interaction) {
        if (!areSuggestionsClosed()) {
            return interaction.reply({ content: 'Voting opens once suggestions are closed.', flags: MessageFlags.Ephemeral });
        }
 
        const all = getSuggestions.all().map((s, i) => ({ ...s, number: i + 1 }));
 
        if (all.length === 0) {
            return interaction.reply({ content: 'No suggestions yet.', flags: MessageFlags.Ephemeral });
        }
        if (all.length > 25) {
            return interaction.reply({ content: 'Too many suggestions to rank (max 25).', flags: MessageFlags.Ephemeral });
        }
 
        let remaining = [...all];
        const picks = [];
 
        await interaction.reply({ ...render(all, remaining, picks), flags: MessageFlags.Ephemeral });
        const message = await interaction.fetchReply();
 
        const collector = message.createMessageComponentCollector({
            componentType: ComponentType.StringSelect,
            filter: (i) => i.user.id === interaction.user.id,
            time: 120_000,
        });
 
        collector.on('collect', async (i) => {
            const chosenId = Number(i.values[0]);
            const chosen = remaining.find((s) => s.id === chosenId);
            remaining = remaining.filter((s) => s.id !== chosenId);
            picks.push(chosen);
 
            // Last one is forced.
            if (remaining.length === 1) {
                picks.push(remaining[0]);
                remaining = [];
            }
 
            if (remaining.length === 0) {
                saveVote(interaction.user.id, picks.map((s) => s.id));
                const summary = picks.map((s, idx) => `${idx + 1}. ${s.title} – <${s.link}>`).join('\n');
                await i.update({ content: `Vote saved!\n\n${summary}`, components: [] });
                collector.stop('done');
            } else {
                await i.update(render(all, remaining, picks));
            }
        });
 
        collector.on('end', async (_collected, reason) => {
            if (reason === 'done') return;
            await interaction.editReply({ content: 'Vote timed out. Nothing was saved.', components: [] }).catch(() => {});
        });
    },
};
 