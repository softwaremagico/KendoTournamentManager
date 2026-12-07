package com.softwaremagico.kt.core.tournaments;

/*-
 * #%L
 * Kendo Tournament Manager (Core)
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

import com.softwaremagico.kt.core.exceptions.TournamentFinishedException;
import com.softwaremagico.kt.core.managers.TeamsOrder;
import com.softwaremagico.kt.core.providers.GroupProvider;
import com.softwaremagico.kt.core.providers.RankingProvider;
import com.softwaremagico.kt.core.providers.TeamProvider;
import com.softwaremagico.kt.core.providers.TournamentExtraPropertyProvider;
import com.softwaremagico.kt.persistence.entities.Fight;
import com.softwaremagico.kt.persistence.entities.Group;
import com.softwaremagico.kt.persistence.entities.Team;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.entities.TournamentExtraProperty;
import com.softwaremagico.kt.persistence.values.LeagueFightsOrder;
import com.softwaremagico.kt.persistence.values.TournamentExtraPropertyKey;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.softwaremagico.kt.persistence.repositories.TournamentRepository;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Abstract base handler for all league-style tournament formats.
 * <p>
 * In a league each team faces every other team (or a scheduled subset) in
 * a round-robin fashion. All matches belong to a single {@link Group} at level 0;
 * there are no subsequent knockout rounds. Concrete subclasses define the
 * specific fight-generation algorithm:
 * </p>
 * <ul>
 *   <li>{@link SimpleLeagueHandler} — standard round-robin order</li>
 *   <li>{@link LoopLeagueHandler} — optimised for continuous round-robin loops</li>
 *   <li>{@link CustomLeagueHandler} — administrator-defined fight order</li>
 *   <li>{@link BubbleSortTournamentHandler} — real-time ranking via bubble-sort</li>
 * </ul>
 * <p>
 * The fight generation order (FIFO vs other strategies) is stored as a
 * {@link TournamentExtraProperty} with key
 * {@link TournamentExtraPropertyKey#LEAGUE_FIGHTS_ORDER_GENERATION}.
 * </p>
 */
@Service
public abstract class LeagueHandler implements ITournamentManager {

    private final GroupProvider groupProvider;
    private final TeamProvider teamProvider;
    private final RankingProvider rankingProvider;
    private final TournamentExtraPropertyProvider tournamentExtraPropertyProvider;


    @Autowired
    protected LeagueHandler(GroupProvider groupProvider, TeamProvider teamProvider, RankingProvider rankingProvider,
                         TournamentExtraPropertyProvider tournamentExtraPropertyProvider) {
        this.groupProvider = groupProvider;
        this.teamProvider = teamProvider;
        this.rankingProvider = rankingProvider;
        this.tournamentExtraPropertyProvider = tournamentExtraPropertyProvider;
    }

    protected Group getFirstGroup(Tournament tournament) {
        final List<Group> groups = groupProvider.getGroups(tournament);
        if (groups.isEmpty()) {
            final Group group = new Group();
            group.setTournament(tournament);
            group.setLevel(0);
            group.setIndex(0);
            group.setTeams(teamProvider.getAll(tournament));
            return addGroup(tournament, group);
        }
        return groups.getFirst();
    }

    protected Group addGroup(Tournament tournament, Integer level) {
        return addGroup(tournament, teamProvider.getAll(tournament), level);
    }

    protected Group addGroup(Tournament tournament, List<Team> teams, Integer level) {
        return addGroup(tournament, teams, level, 0);
    }

    protected Group addGroup(Tournament tournament, List<Team> teams, Integer level, Integer index) {
        final Group group = new Group();
        group.setTournament(tournament);
        group.setLevel(level);
        group.setIndex(index);
        group.setTeams(teams);
        return addGroup(tournament, group);
    }

    protected TournamentExtraProperty getLeagueFightsOrder(Tournament tournament) {
        TournamentExtraProperty extraProperty = tournamentExtraPropertyProvider.getByTournamentAndProperty(tournament,
                TournamentExtraPropertyKey.LEAGUE_FIGHTS_ORDER_GENERATION);
        if (extraProperty == null) {
            extraProperty = tournamentExtraPropertyProvider.save(new TournamentExtraProperty(tournament,
                    TournamentExtraPropertyKey.LEAGUE_FIGHTS_ORDER_GENERATION, LeagueFightsOrder.FIFO.name()));
        }
        return extraProperty;
    }

    protected DrawResolution getDefaultDrawResolution() {
        return DrawResolution.BOTH_ELIMINATED;
    }

    public DrawResolution getDrawResolution(Tournament tournament) {
        final TournamentExtraProperty extraProperty = tournamentExtraPropertyProvider.getByTournamentAndProperty(tournament,
                TournamentExtraPropertyKey.KING_DRAW_RESOLUTION, getDefaultDrawResolution().name());
        return DrawResolution.getFromTag(extraProperty.getPropertyValue());
    }

    public TournamentExtraProperty getKingIndex(Tournament tournament, TournamentRepository tournamentRepository) {
        final TournamentExtraProperty extraProperty = tournamentExtraPropertyProvider.getByTournamentAndProperty(tournament,
                TournamentExtraPropertyKey.KING_INDEX, "1");
        //It is lazy the tournament.
        extraProperty.setTournament(tournamentRepository.findById(extraProperty.getTournament().getId()).orElse(null));
        return extraProperty;
    }

    protected Team getNextKingTeam(List<Team> teams, List<Team> winners, List<Team> losers, Tournament tournament,
                                   TournamentRepository tournamentRepository) {
        final AtomicInteger kingIndex = new AtomicInteger(0);
        final TournamentExtraProperty extraProperty = getKingIndex(tournament, tournamentRepository);
        try {
            kingIndex.addAndGet(Integer.parseInt(extraProperty.getPropertyValue()));
        } catch (NumberFormatException | NullPointerException e) {
            kingIndex.set(1);
        }
        kingIndex.getAndIncrement();
        // Avoid repeating a winner.
        Integer forbiddenWinner = null;
        for (final Team winner : winners) {
            if (teams.indexOf(winner) == (kingIndex.get() % teams.size())) {
                forbiddenWinner = kingIndex.getAndIncrement();
            }
        }
        // Avoid repeating a loser.
        for (final Team loser : losers) {
            if (teams.indexOf(loser) == (kingIndex.get() % teams.size())) {
                kingIndex.getAndIncrement();
                //Avoid the new one is still the winner.
                if (forbiddenWinner != null && (kingIndex.get() % teams.size()) == (forbiddenWinner % teams.size())) {
                    kingIndex.getAndIncrement();
                }
            }
        }

        // Get the next team and save index.
        final Team nextTeam = teams.get(kingIndex.get() % teams.size());
        extraProperty.setPropertyValue(String.valueOf(kingIndex.get()));
        tournamentExtraPropertyProvider.save(extraProperty);
        return nextTeam;
    }

    protected List<Fight> generateNextKingFight(Tournament tournament, Group group, String createdBy,
                                                TournamentRepository tournamentRepository) {
        final Fight lastFight = group.getFights().get(group.getFights().size() - 1);

        final Fight newFight = new Fight();
        newFight.setTournament(tournament);
        // Previous winner with no draw
        if (lastFight.getWinner() != null) {
            newFight.setTeam1(lastFight.getWinner());
            newFight.setTeam2(getNextKingTeam(group.getTeams(), Collections.singletonList(lastFight.getWinner()),
                    Collections.singletonList(lastFight.getLoser()), tournament, tournamentRepository));
        } else {
            final DrawResolution drawResolution = getDrawResolution(tournament);
            switch (drawResolution) {
                case BOTH_ELIMINATED -> {
                    newFight.setTeam1(getNextKingTeam(group.getTeams(), new ArrayList<>(),
                            Arrays.asList(lastFight.getTeam1(), lastFight.getTeam2()), tournament, tournamentRepository));
                    newFight.setTeam2(getNextKingTeam(group.getTeams(), new ArrayList<>(),
                            Arrays.asList(lastFight.getTeam1(), lastFight.getTeam2(), newFight.getTeam1()), tournament,
                            tournamentRepository));
                }
                case OLDEST_ELIMINATED -> {
                    //Oldest is Team1 always.
                    newFight.setTeam1(lastFight.getTeam2());
                    newFight.setTeam2(getNextKingTeam(group.getTeams(), Collections.singletonList(lastFight.getTeam2()),
                            Collections.singletonList(lastFight.getTeam1()), tournament, tournamentRepository));
                }
                case NEWEST_ELIMINATED -> {
                    //Newest is Team2 always.
                    newFight.setTeam1(lastFight.getTeam1());
                    newFight.setTeam2(getNextKingTeam(group.getTeams(), Collections.singletonList(lastFight.getTeam1()),
                            Collections.singletonList(lastFight.getTeam2()), tournament, tournamentRepository));
                }
                default -> {
                    // Ignore.
                }
            }
        }
        newFight.generateDuels(createdBy);
        //Fight is saved in a group by cascade.
        group.getFights().add(newFight);
        groupProvider.save(group);
        return Collections.singletonList(newFight);
    }


    @Override
    public List<Group> getGroups(Tournament tournament, Integer level) {
        if (level == 0) {
            return getGroups(tournament);
        }
        return new ArrayList<>();
    }


    @Override
    public List<Group> getGroups(Tournament tournament) {
        final List<Group> groups = new ArrayList<>();
        groups.add(getFirstGroup(tournament));
        return groups;
    }

    @Override
    public Group addGroup(Tournament tournament, Group group) {
        final List<Group> existingGroups = groupProvider.getGroups(tournament);
        if (!existingGroups.isEmpty()) {
            final Group existingGroup = existingGroups.getFirst();
            // For league tournaments there is only one group; if we're updating that same group,
            // keep the row and update it in-place to avoid detached entity issues.
            if (group.getId() != null && Objects.equals(existingGroup.getId(), group.getId())) {
                return groupProvider.addGroup(tournament, group);
            }
            groupProvider.delete(tournament);
        }
        return groupProvider.addGroup(tournament, group);
    }

    @Override
    public void removeGroup(Tournament tournament, Integer level, Integer groupIndex) {
        if (level == 0 && groupIndex == 0) {
            groupProvider.delete(tournament);
        }
    }

    @Override
    public boolean exist(Tournament tournament, Team team) {
        final List<Group> groups = groupProvider.getGroups(tournament);
        if (!groups.isEmpty()) {
            return groups.getFirst().getTeams().contains(team);
        }
        return false;
    }

    @Override
    public void removeTeams(Tournament tournament, Integer level) {
        final List<Group> groups = groupProvider.getGroups(tournament);
        if (!groups.isEmpty()) {
            groups.getFirst().getTeams().clear();
            groupProvider.save(groups.getFirst());
        }
    }

    @Override
    public void setDefaultFightAreas(Tournament tournament) {
        final Group group = getFirstGroup(tournament);
        group.setShiaijo(0);
        groupProvider.save(group);
    }

    @Override
    public Group getGroup(Tournament tournament, Fight fight) {
        if (getFirstGroup(tournament).isFightOfGroup(fight)) {
            return getFirstGroup(tournament);
        }
        return null;
    }

    @Override
    public void setHowManyTeamsOfGroupPassToTheTree(Integer winners) {
        // Do nothing.
    }

    @Override
    public int getIndex(Integer level, Group group) {
        return 0;
    }

    @Override
    public boolean isTheLastFight(Tournament tournament) {
        final List<Fight> fights = getFirstGroup(tournament).getFights();
        return (!fights.isEmpty()) && (fights.size() == 1 || fights.get(fights.size() - 2).isOver());
    }

    @Override
    public void removeFights(Tournament tournament) {
        final Group group = getFirstGroup(tournament);
        group.removeFights();
        groupProvider.save(group);
    }

    @Override
    public void removeTeams(Tournament tournament) {
        final Group group = getFirstGroup(tournament);
        group.removeTeams();
        groupProvider.save(group);
    }

    @Override
    public int getIndexOfGroup(Group group) {
        return getIndex(0, group);
    }

    @Override
    public List<Group> getGroupsByShiaijo(Tournament tournament, Integer shiaijo) {
        return groupProvider.getGroupsByShiaijo(tournament, shiaijo);
    }

    @Override
    public void createNextLevel(Tournament tournament) throws TournamentFinishedException {
        // Only one level is necessary.
    }

    @Override
    public boolean hasDrawScore(Group group) {
        final List<Team> teamsInDraw = rankingProvider.getFirstTeamsWithDrawScore(group, group.getNumberOfWinners());
        return (teamsInDraw != null);
    }

    @Override
    public List<Fight> createInitialFights(Tournament tournament, TeamsOrder teamsOrder, String createdBy) {
        return createFights(tournament, teamsOrder, 0, createdBy);
    }

    @Override
    public List<Fight> generateNextFights(Tournament tournament, String createdBy) {
        return new ArrayList<>();
    }
}
