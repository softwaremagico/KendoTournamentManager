package com.softwaremagico.kt.persistence.entities;

/*-
 * #%L
 * Kendo Tournament Manager (Persistence)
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

import com.softwaremagico.kt.utils.IName;
import jakarta.persistence.Cacheable;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.Cache;
import org.hibernate.annotations.CacheConcurrencyStrategy;
import org.hibernate.annotations.Fetch;
import org.hibernate.annotations.FetchMode;

import java.text.Collator;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Entity
@org.hibernate.annotations.Filter(name = "tenantFilter", condition = "tenant_id = :tenantId")
@Cacheable
@Cache(usage = CacheConcurrencyStrategy.READ_WRITE)
@Table(name = "teams", uniqueConstraints = @UniqueConstraint(columnNames = {"name", "tournament"}), indexes = {
        @Index(name = "ind_teams_tournament", columnList = "tournament"),
})
public class Team extends Element implements Comparable<Team>, IName {

    @Column(name = "name", nullable = false)
    private String name;

    @ManyToMany
    @Fetch(FetchMode.JOIN)
    @JoinTable(name = "members_of_team", joinColumns = @JoinColumn(name = "team_id"), inverseJoinColumns = @JoinColumn(name = "member_id"))
    @OrderColumn(name = "member_index")
    private List<Participant> members;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tournament", nullable = false)
    private Tournament tournament;

    public Team() {
        super();
        members = new ArrayList<>();
    }

    public Team(String name, Tournament tournament) {
        this();
        setName(name);
        setTournament(tournament);
    }

    @Override
    public String toString() {
        return this.getName();
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public List<Participant> getMembers() {
        return members;
    }

    public void setMembers(List<Participant> members) {
        this.members = members;
    }

    public void addMember(Participant member) {
        this.members.add(member);
    }

    public void removeMember(Participant member) {
        this.members.remove(member);
    }

    public Tournament getTournament() {
        return tournament;
    }

    public void setTournament(Tournament tournament) {
        this.tournament = tournament;
    }

    public boolean isMember(Participant member) {
        return members.contains(member);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (o == null || getClass() != o.getClass()) {
            return false;
        }
        final Team team = (Team) o;
        if (this.getId() != null && team.getId() != null) {
            return Objects.equals(this.getId(), team.getId());
        }
        if (!Objects.equals(this.name, team.name)) {
            return false;
        }
        if (this.tournament == team.tournament) {
            return true;
        }
        if (this.tournament == null || team.tournament == null) {
            return false;
        }
        if (this.tournament.getId() != null && team.tournament.getId() != null) {
            return Objects.equals(this.tournament.getId(), team.tournament.getId());
        }
        return false;
    }

    @Override
    public int hashCode() {
        if (this.getId() != null) {
            return Objects.hash(this.getId());
        }
        final Integer tournamentId = this.tournament != null ? this.tournament.getId() : null;
        if (tournamentId != null) {
            return Objects.hash(this.name, tournamentId);
        }
        return Objects.hash(this.name, System.identityHashCode(this.tournament));
    }

    @Override
    public int compareTo(Team team) {
        // Ignore accents
        final Collator collator = Collator.getInstance(new Locale("es"));
        collator.setStrength(Collator.SECONDARY);
        collator.setDecomposition(Collator.FULL_DECOMPOSITION);

        final int nameComparison = collator.compare(getName(), team.getName());
        if (nameComparison != 0) {
            return nameComparison;
        }
        if (this.getId() != null && team.getId() != null) {
            return this.getId().compareTo(team.getId());
        }
        final Integer thisTournamentId = this.tournament != null ? this.tournament.getId() : null;
        final Integer otherTournamentId = team.tournament != null ? team.tournament.getId() : null;
        if (thisTournamentId != null && otherTournamentId != null) {
            return thisTournamentId.compareTo(otherTournamentId);
        }
        return Integer.compare(System.identityHashCode(this.tournament), System.identityHashCode(team.tournament));
    }
}
