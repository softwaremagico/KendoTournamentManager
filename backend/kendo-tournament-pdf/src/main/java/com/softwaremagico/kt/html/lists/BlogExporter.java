package com.softwaremagico.kt.html.lists;

/*-
 * #%L
 * Kendo Tournament Manager (PDF)
 * %%
 * Copyright (C) 2021 - 2026 Softwaremagico
 * %%
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 * #L%
 */

import com.softwaremagico.kt.core.controller.models.DuelDTO;
import com.softwaremagico.kt.core.controller.models.FightDTO;
import com.softwaremagico.kt.core.controller.models.GroupDTO;
import com.softwaremagico.kt.core.controller.models.ParticipantDTO;
import com.softwaremagico.kt.core.controller.models.RoleDTO;
import com.softwaremagico.kt.core.controller.models.ScoreOfCompetitorDTO;
import com.softwaremagico.kt.core.controller.models.ScoreOfTeamDTO;
import com.softwaremagico.kt.core.controller.models.TournamentDTO;
import com.softwaremagico.kt.persistence.values.Score;
import com.softwaremagico.kt.persistence.values.SwissTieBreakRule;
import com.softwaremagico.kt.persistence.values.TournamentType;
import com.softwaremagico.kt.utils.NameUtils;
import com.softwaremagico.kt.utils.ShiaijoName;
import org.springframework.context.MessageSource;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;


public class BlogExporter {
    private static final String NEW_LINE = "&nbsp;\n";
    private static final String CLOSING_DIV = "</div>";
    private static final String CLOSING_H4_WITH_NEW_LINE = "</h4>\n";

    public record ScoreData(List<ScoreOfTeamDTO> scoreOfTeams, List<ScoreOfCompetitorDTO> scoreOfCompetitors) {
    }

    private final MessageSource messageSource;
    private final Locale locale;

    private final TournamentDTO tournament;

    private final List<RoleDTO> roles;

    private final List<GroupDTO> groups;

    private final List<FightDTO> fights;

    private final List<ParticipantDTO> competitors;

    private final List<ScoreOfTeamDTO> scoreOfTeams;

    private final List<ScoreOfCompetitorDTO> scoreOfCompetitors;

    @SuppressWarnings("java:S107")
    public BlogExporter(MessageSource messageSource, Locale locale, TournamentDTO tournament, List<RoleDTO> roles,
                        List<GroupDTO> groups, List<ParticipantDTO> competitors, List<ScoreOfTeamDTO> scoreOfTeams,
                        List<ScoreOfCompetitorDTO> scoreOfCompetitors) {
        this.messageSource = messageSource;
        this.locale = locale;
        this.tournament = tournament;
        this.roles = roles;
        this.groups = groups;
        this.fights = groups.stream().flatMap(groupDTO -> groupDTO.getFights().stream()).toList();
        this.competitors = new ArrayList<>(competitors);
        this.competitors.sort(Comparator.comparing(NameUtils::getLastnameName));
        this.scoreOfTeams = scoreOfTeams;
        this.scoreOfCompetitors = scoreOfCompetitors;
    }

    public BlogExporter(MessageSource messageSource, Locale locale, TournamentDTO tournament, List<RoleDTO> roles,
                        List<GroupDTO> groups, List<ParticipantDTO> competitors, ScoreData scoreData) {
        this(messageSource, locale, tournament, roles, groups, competitors, scoreData.scoreOfTeams(), scoreData.scoreOfCompetitors());
    }

    /**
     * Returns the translated message, or the message key itself when no translation is found.
     */
    private String getMessage(String key) {
        return messageSource.getMessage(key, null, key, locale);
    }

    /**
     * Header of the document
     */
    private static void addTitle(StringBuilder stringBuilder, TournamentDTO tournament) {
        stringBuilder.append("<h2>").append(tournament.getName()).append("</h2>\n");
    }

    public String getWordpressFormat() {
        final StringBuilder stringBuilder = new StringBuilder();
        addTitle(stringBuilder, tournament);
        addInformation(stringBuilder, tournament);
        addCompetitors(stringBuilder);
        addScoreTables(stringBuilder, tournament);
        if (tournament.getTeamSize() > 1 || tournament.getType() == TournamentType.SWISS) {
            addTeamClassificationTable(stringBuilder);
        }
        addCompetitorClassificationTable(stringBuilder);
        return stringBuilder.toString();
    }

    /**
     * Extra information of the tournament
     */
    private void addInformation(StringBuilder stringBuilder, TournamentDTO tournament) {
        stringBuilder.append(getMessage("tournament.type." + tournament.getType().getCode()));
        if (tournament.getTeamSize() > 1) {
            stringBuilder.append(" (").append(getMessage("classification.teams.name")).append(" ")
                    .append(tournament.getTeamSize()).append(").\n");
        } else {
            stringBuilder.append(".\n");
        }
        stringBuilder.append(NEW_LINE);
    }

    /**
     * List of all people that goes to the championship.
     */
    private void addCompetitors(StringBuilder stringBuilder) {
        stringBuilder.append("<h4>").append(getMessage("club.list")).append("</h4>");
        final List<List<String>> rows = new ArrayList<>();
        for (final ParticipantDTO competitor : competitors) {
            final List<String> columns = new ArrayList<>();

            final RoleDTO competitorsRole = roles.stream().filter(roleDTO -> Objects.equals(roleDTO.getParticipant(), competitor)).findFirst().orElse(null);
            if (competitorsRole != null) {
                columns.add(NameUtils.getLastnameName(competitor));
                columns.add(getMessage("role.type." + competitorsRole.getRoleType().getCode()));
                rows.add(columns);
            }
        }
        final int[] widths = {30, 15};
        createTable(stringBuilder, rows, widths);
    }

    /**
     * Create the tables with the results of the fights.
     */
    private void addScoreTables(StringBuilder stringBuilder, TournamentDTO tournament) {
        stringBuilder.append(NEW_LINE + "<h4>").append(getMessage("fight.list")).append("</h4>");

        final int[] widths = {25, 5, 5, 5, 5, 5, 5, 5, 25};
        final boolean swiss = tournament.getType() == TournamentType.SWISS;
        final List<GroupDTO> orderedGroups = swiss
                ? groups.stream().sorted(Comparator.comparingInt(GroupDTO::getLevel).thenComparingInt(GroupDTO::getIndex)).toList()
                : groups;
        Integer previousLevel = null;
        for (int i = 0; i < orderedGroups.size(); i++) {
            final GroupDTO group = orderedGroups.get(i);
            if (swiss && !Objects.equals(previousLevel, group.getLevel())) {
                stringBuilder.append("<h4>").append(getMessage("tournament.phase")).append(" ")
                        .append(group.getLevel() + 1).append(CLOSING_H4_WITH_NEW_LINE);
                previousLevel = group.getLevel();
            }
            appendGroupHeader(stringBuilder, group, swiss ? group.getIndex() : i);
            appendGroupFights(stringBuilder, tournament, widths, group);
        }
    }

    private void appendGroupHeader(StringBuilder stringBuilder, GroupDTO group, int groupIndex) {
        if (groups.size() > 1) {
            stringBuilder.append("<h4>").append(getMessage("tournament.group"))
                    .append(" ").append(groupIndex + 1).append(" (")
                    .append(getMessage("tournament.shiaijo")).append(" ")
                    .append(ShiaijoName.getShiaijoName(group.getShiaijo())).append(")")
                    .append(CLOSING_H4_WITH_NEW_LINE);
        }
    }

    private void appendGroupFights(StringBuilder stringBuilder, TournamentDTO tournament, int[] widths, GroupDTO group) {
        for (final FightDTO fight : fights) {
            if (!group.getFights().contains(fight)) {
                continue;
            }
            if (tournament.getTeamSize() > 1) {
                stringBuilder.append(NEW_LINE).append("<h5>").append(fight.getTeam1().getName()).append(" - ")
                        .append(fight.getTeam2().getName()).append("</h5>\n");
            }
            createTable(stringBuilder, createFightRows(fight), widths);
        }
    }

    private List<List<String>> createFightRows(FightDTO fight) {
        final List<List<String>> rows = new ArrayList<>();
        for (final DuelDTO duelDTO : fight.getDuels()) {
            rows.add(createFightRow(duelDTO));
        }
        return rows;
    }

    private List<String> createFightRow(DuelDTO duelDTO) {
        final List<String> columns = new ArrayList<>();
        columns.add(NameUtils.getLastnameName(duelDTO.getCompetitor1()));
        columns.add(getFaultsDiv(duelDTO, true));
        columns.add(getScoreDiv(duelDTO, 1, true));
        columns.add(getScoreDiv(duelDTO, 0, true));
        columns.add(getDrawFight(duelDTO));
        columns.add(getScoreDiv(duelDTO, 0, false));
        columns.add(getScoreDiv(duelDTO, 1, false));
        columns.add(getFaultsDiv(duelDTO, false));
        columns.add(duelDTO.getCompetitor2() != null ? NameUtils.getLastnameName(duelDTO.getCompetitor2()) : "");
        return columns;
    }

    private void addTeamClassificationTable(StringBuilder stringBuilder) {
        stringBuilder.append(NEW_LINE + "<h4>").append(getMessage("classification.score"))
                .append(CLOSING_H4_WITH_NEW_LINE);
        final List<List<String>> rows = new ArrayList<>();
        // Header
        List<String> columns = new ArrayList<>();
        columns.add("<b>" + getMessage("classification.team.name") + "</b>");
        columns.add("<b>" + getMessage("classification.teams.fights.won") + "</b>");
        final SwissTieBreakRule rule = scoreOfTeams.stream().map(ScoreOfTeamDTO::getSwissTieBreakRuleUsed)
                .filter(Objects::nonNull).findFirst().orElse(null);
        final boolean showTieBreak = tournament.getType() == TournamentType.SWISS
                && (rule == SwissTieBreakRule.BUCHHOLZ || rule == SwissTieBreakRule.MEDIAN_BUCHHOLZ
                || rule == SwissTieBreakRule.SONNEBORN_BERGER);
        if (showTieBreak) {
            final String key = switch (rule) {
                case MEDIAN_BUCHHOLZ -> "classification.teams.tie.break.median.buchholz";
                case SONNEBORN_BERGER -> "classification.teams.tie.break.sonneborn.berger";
                default -> "classification.teams.tie.break.buchholz";
            };
            columns.add("<b>" + getMessage(key) + "</b>");
        }
        columns.add("<b>" + getMessage("classification.teams.duels.won") + "</b>");
        columns.add("<b>" + getMessage("classification.teams.hits") + "</b>");
        rows.add(columns);

        for (final ScoreOfTeamDTO scoreOfTeam : scoreOfTeams) {
            columns = new ArrayList<>();
            columns.add(NameUtils.getShortName(scoreOfTeam.getTeam()));
            columns.add(scoreOfTeam.getWonFights() + "/" + scoreOfTeam.getDrawFights());
            if (showTieBreak) {
                final String format = rule == SwissTieBreakRule.SONNEBORN_BERGER ? "%.1f" : "%.0f";
                columns.add(scoreOfTeam.getSwissTieBreakValue() == null ? "-"
                        : String.format(locale, format, scoreOfTeam.getSwissTieBreakValue()));
            }
            columns.add(scoreOfTeam.getWonDuels() + "/" + scoreOfTeam.getDrawDuels());
            columns.add(String.valueOf(scoreOfTeam.getHits()));
            rows.add(columns);
        }
        final int[] widths = showTieBreak ? new int[]{20, 10, 10, 10, 10} : new int[]{20, 10, 10, 10};
        createTable(stringBuilder, rows, widths);
    }

    private void addCompetitorClassificationTable(StringBuilder stringBuilder) {
        stringBuilder.append(NEW_LINE + "<h4>").append(getMessage("classification.competitors.title"))
                .append(CLOSING_H4_WITH_NEW_LINE);
        final List<List<String>> rows = new ArrayList<>();
        // Header
        List<String> columns = new ArrayList<>();
        columns.add("<b>" + getMessage("classification.competitors.competitor.name") + "</b>");
        columns.add("<b>" + getMessage("classification.competitors.duels.won") + "</b>");
        columns.add("<b>" + getMessage("classification.competitors.hits") + "</b>");
        rows.add(columns);

        for (final ScoreOfCompetitorDTO scoreOfCompetitor : scoreOfCompetitors) {
            columns = new ArrayList<>();
            columns.add(NameUtils.getLastnameName(scoreOfCompetitor.getCompetitor()));
            columns.add(scoreOfCompetitor.getWonDuels() + "/" + scoreOfCompetitor.getDrawDuels());
            columns.add(String.valueOf(scoreOfCompetitor.getHits()));
            rows.add(columns);
        }
        final int[] widths = {30, 15, 15};
        createTable(stringBuilder, rows, widths);
    }

    private void createTable(StringBuilder stringBuilder, List<List<String>> rows, int[] widths) {
        stringBuilder.append("<table>\n");
        stringBuilder.append("<tbody>\n");
        for (final List<String> row : rows) {
            stringBuilder.append("<tr>\n");
            int columnNumber = 0;
            for (final String column : row) {
                if (widths != null && columnNumber < widths.length) {
                    stringBuilder.append("<td style=\"width:").append(widths[columnNumber]).append("%\">\n");
                } else {
                    stringBuilder.append("<td>\n");
                }
                stringBuilder.append(column);
                stringBuilder.append("</td>\n");
                columnNumber++;
            }
            stringBuilder.append("</tr>\n");
        }
        stringBuilder.append("</tbody>\n");
        stringBuilder.append("</table>\n");
    }

    private String getDrawFight(DuelDTO duelDTO) {
        // Draw Fights
        if (duelDTO.getWinner() == 0 && duelDTO.isOver()) {
            return "<div style=\"text-align: center;\">"
                    + Score.DRAW.getPdfAbbreviation()
                    + CLOSING_DIV;
        } else {
            return String.valueOf(Score.EMPTY.getPdfAbbreviation());
        }
    }

    private String getFaultsDiv(DuelDTO duelDTO, boolean leftTeam) {
        final boolean fault = getFaults(duelDTO, leftTeam);
        if (!fault) {
            return "";
        }
        return "<div style=\"width: 0;height: 0;border-left: 5px solid transparent;border-right: 5px solid transparent;border-bottom: 10px solid black;\">"
                + CLOSING_DIV;
    }

    private boolean getFaults(DuelDTO duelDTO, boolean leftTeam) {
        if (leftTeam) {
            return duelDTO.getCompetitor1Fault();
        } else {
            return duelDTO.getCompetitor2Fault();
        }
    }

    private String getScoreDiv(DuelDTO duelDTO, int score, boolean leftTeam) {
        final Score scoreText = getScore(duelDTO, score, leftTeam);
        if (scoreText == null || scoreText == Score.EMPTY) {
            return "";
        }
        final int scoreTime = getScoreTime(duelDTO, score, leftTeam);
        return "<div style=\"border-radius: 50%;border: 1px solid black; text-align: center;height=100%\""
                + (scoreTime > 0 ? "  title=\"" + scoreTime + "&quot;\">" : ">")
                + String.valueOf(scoreText.getPdfAbbreviation()).replace(" ", "&nbsp;")
                + CLOSING_DIV;
    }

    private int getScoreTime(DuelDTO duelDTO, int score, boolean leftTeam) {
        final List<Integer> scoreTimes = leftTeam ? duelDTO.getCompetitor1ScoreTime() : duelDTO.getCompetitor2ScoreTime();
        if (scoreTimes == null || score < 0 || score >= scoreTimes.size()) {
            return -1;
        }
        return scoreTimes.get(score);
    }

    private Score getScore(DuelDTO duelDTO, int score, boolean leftTeam) {
        final List<Score> scores = leftTeam ? duelDTO.getCompetitor1Score() : duelDTO.getCompetitor2Score();
        if (scores == null || score < 0 || score >= scores.size()) {
            return null;
        }
        return scores.get(score);
    }
}
