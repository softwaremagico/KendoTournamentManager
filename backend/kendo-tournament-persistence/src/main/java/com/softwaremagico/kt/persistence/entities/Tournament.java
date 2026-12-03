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

import com.softwaremagico.kt.persistence.encryption.IntegerCryptoConverter;
import com.softwaremagico.kt.persistence.encryption.LocalDateTimeCryptoConverter;
import com.softwaremagico.kt.persistence.encryption.StringCryptoConverter;
import com.softwaremagico.kt.persistence.encryption.TournamentTypeCryptoConverter;
import com.softwaremagico.kt.persistence.values.ScoreType;
import com.softwaremagico.kt.persistence.values.TournamentType;
import com.softwaremagico.kt.utils.IName;
import jakarta.persistence.Cacheable;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.Cache;
import org.hibernate.annotations.CacheConcurrencyStrategy;

import java.time.LocalDateTime;

/**
 * JPA entity that represents a kendo tournament.
 * <p>
 * A tournament groups a collection of {@link Team}s that compete in
 * {@link Fight}s across one or more shiaijos (fighting areas). The tournament
 * format is determined by {@link TournamentType} and may be further customised
 * through {@link TournamentExtraProperty} records.
 * </p>
 * <p>
 * Sensitive fields (name, durations, type) are encrypted at rest using the
 * configured
 * {@link com.softwaremagico.kt.persistence.encryption.StringCryptoConverter}
 * converters. The second-level cache is enabled for read-heavy workloads.
 * </p>
 */
@Entity
@org.hibernate.annotations.Filter(name = "tenantFilter", condition = "tenant_id = :tenantId")
@Cacheable
@Cache(usage = CacheConcurrencyStrategy.READ_WRITE)
@Table(name = "tournaments", uniqueConstraints = {@UniqueConstraint(columnNames = {"tenant_id", "name"})})
@SuppressWarnings("java:S2160")
public class Tournament extends Element implements IName {
    /** Default duel duration in seconds (3 minutes). */
    public static final int DEFAULT_DURATION = 180;

    /** Human-readable name of the tournament. Must be unique across the system. */
    @Column(name = "name", nullable = false)
    @Convert(converter = StringCryptoConverter.class)
    private String name;

    /**
     * Number of simultaneous shiaijos (fighting areas) available in this
     * tournament.
     */
    @Column(name = "shiaijos", nullable = false)
    @Convert(converter = IntegerCryptoConverter.class)
    private Integer shiaijos;

    /** Maximum number of members a team can have (including substitutes). */
    @Column(name = "team_size", nullable = false)
    @Convert(converter = IntegerCryptoConverter.class)
    private Integer teamSize;

    /**
     * Number of members per team that actually compete in each fight. When
     * {@code fightSize < teamSize}, the remaining members are substitutes.
     */
    @Column(name = "fight_size")
    @Convert(converter = IntegerCryptoConverter.class)
    private Integer fightSize;

    /**
     * The structural format of this tournament (league, championship, kachinuki,
     * etc.).
     */
    @Column(name = "tournament_type", nullable = false)
    @Convert(converter = TournamentTypeCryptoConverter.class)
    private TournamentType type;

    /**
     * Scoring rules configuration that determines how team/competitor rankings are
     * calculated.
     */
    @OneToOne(fetch = FetchType.EAGER, cascade = CascadeType.ALL)
    @JoinColumn(name = "tournament_score")
    private TournamentScore tournamentScore;

    /**
     * Maximum duration of each duel in seconds. Defaults to
     * {@link #DEFAULT_DURATION} (180 s).
     */
    @Column(name = "duels_duration", nullable = false)
    @Convert(converter = IntegerCryptoConverter.class)
    private Integer duelsDuration = DEFAULT_DURATION;

    /**
     * Whether the tournament is locked. A locked tournament prevents further score
     * edits and is treated as finished from the system's perspective.
     */
    @Column(name = "locked", nullable = false)
    private boolean locked = false;

    /**
     * Timestamp at which this tournament was locked, or {@code null} if still open.
     */
    @Column(name = "locked_at")
    @Convert(converter = LocalDateTimeCryptoConverter.class)
    private LocalDateTime lockedAt;

    /**
     * Version of the public registration invitation. Incrementing it revokes all
     * previously printed links/QR codes for this tournament.
     */
    @Column(name = "registration_version", nullable = false)
    private int registrationVersion = 1;

    /** Version used to revoke guest access links independently of registration links. */
    @Column(name = "guest_invitation_version", nullable = false)
    private int guestInvitationVersion = 1;

    /**
     * Timestamp at which the first fight was started, or {@code null} if not yet
     * begun.
     */
    @Column(name = "started_at")
    @Convert(converter = LocalDateTimeCryptoConverter.class)
    private LocalDateTime startedAt;

    /**
     * Timestamp at which the last fight was finished and the tournament concluded.
     */
    @Column(name = "finished_at")
    @Convert(converter = LocalDateTimeCryptoConverter.class)
    private LocalDateTime finishedAt;

    public Tournament() {
        super();
    }

    public Tournament(String name, int shiaijos, int teamSize, TournamentType type, String createdBy) {
        this(name, shiaijos, teamSize, type, createdBy, ScoreType.INTERNATIONAL);
    }

    public Tournament(String name, int shiaijos, int teamSize, TournamentType type, String createdBy,
            ScoreType scoreType) {
        this();
        this.setName(name);
        this.setShiaijos(shiaijos);
        this.setTeamSize(teamSize);
        this.setType(type);
        this.setCreatedBy(createdBy);
        // Swiss tournaments use 3 points for wins and 1 for draws by default,
        // matching the standard Swiss system (coincides with the CUSTOM score type).
        // These defaults apply to newly created tournaments. Existing tournaments in
        // the database that have not been updated will use the fallback logic in the
        // handlers.
        if (TournamentType.SWISS == type) {
            this.setTournamentScore(new TournamentScore(scoreType, TournamentScore.SWISS_DEFAULT_WIN_POINTS,
                    TournamentScore.SWISS_DEFAULT_DRAW_POINTS));
        } else {
            this.setTournamentScore(new TournamentScore(scoreType));
        }
    }

    public String getName() {
        return this.name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Integer getTeamSize() {
        if (this.type != null && this.type != TournamentType.SENBATSU) {
            return this.teamSize;
        }
        return 1;
    }

    public void setTeamSize(Integer teamSize) {
        this.teamSize = teamSize;
    }

    public TournamentType getType() {
        return this.type;
    }

    public void setType(TournamentType type) {
        this.type = type;
    }

    public Integer getShiaijos() {
        return this.shiaijos;
    }

    public void setShiaijos(Integer shiaijos) {
        this.shiaijos = shiaijos;
    }

    public TournamentScore getTournamentScore() {
        return this.tournamentScore;
    }

    public void setTournamentScore(TournamentScore tournamentScore) {
        this.tournamentScore = tournamentScore;
    }

    public Integer getDuelsDuration() {
        return this.duelsDuration;
    }

    public void setDuelsDuration(Integer duelsDuration) {
        this.duelsDuration = duelsDuration;
    }

    public boolean isLocked() {
        return this.locked;
    }

    public void setLocked(boolean locked) {
        this.locked = locked;
    }

    public int getRegistrationVersion() {
        // Existing rows created before this column was added may hold 0.
        return Math.max(1, this.registrationVersion);
    }

    public void setRegistrationVersion(int registrationVersion) {
        this.registrationVersion = Math.max(1, registrationVersion);
    }

    /**
     * Invalidates every registration link issued before this call.
     */
    public int renewRegistration() {
        // Legacy rows may still hold 0. Go through the setter so a renewal always
        // produces a version that no previously issued invitation can match.
        setRegistrationVersion(getRegistrationVersion() + 1);
        return getRegistrationVersion();
    }

    public int getGuestInvitationVersion() {
        return Math.max(1, guestInvitationVersion);
    }

    public int renewGuestInvitation() {
        guestInvitationVersion = Math.addExact(getGuestInvitationVersion(), 1);
        return guestInvitationVersion;
    }

    public LocalDateTime getLockedAt() {
        return this.lockedAt;
    }

    public void setLockedAt(LocalDateTime lockedAt) {
        this.lockedAt = lockedAt;
    }

    public LocalDateTime getStartedAt() {
        return this.startedAt;
    }

    public void setStartedAt(LocalDateTime startedAt) {
        this.startedAt = startedAt;
    }

    public Integer getFightSize() {
        if (this.fightSize != null) {
            return this.fightSize;
        }
        return this.teamSize;
    }

    public void setFightSize(Integer fightSize) {
        this.fightSize = fightSize;
    }

    public void updateFinishedAt(LocalDateTime finishedAt) {
        if (this.finishedAt == null) {
            this.finishedAt = finishedAt;
            // Reset if new fights are added
        } else if (finishedAt == null) {
            this.finishedAt = null;
        }
    }

    public LocalDateTime getFinishedAt() {
        return this.finishedAt;
    }

    public void setFinishedAt(LocalDateTime finishedAt) {
        this.finishedAt = finishedAt;
    }

    @Override
    public String toString() {
        return this.getName();
    }
}
