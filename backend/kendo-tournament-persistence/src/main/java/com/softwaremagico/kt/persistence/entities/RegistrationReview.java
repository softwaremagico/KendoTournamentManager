package com.softwaremagico.kt.persistence.entities;

/*-
 * #%L
 * Kendo Tournament Manager (Persistence)
 * %%
 * Copyright (C) 2021 - 2026 SoftwareMagico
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

import com.softwaremagico.kt.persistence.encryption.StringCryptoConverter;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import com.softwaremagico.kt.persistence.values.RoleType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDateTime;

/**
 * Audit record for a public registration awaiting an organizer's decision.
 * Submitted identity data must not be used to modify a participant until the
 * request has been approved.
 */
@Entity
@org.hibernate.annotations.Filter(name = "tenantFilter", condition = "tenant_id = :tenantId")
@Table(name = "registration_reviews", indexes = {
        @Index(name = "ind_reg_review_tenant_status", columnList = "tenant_id, status"),
        @Index(name = "ind_reg_review_tournament", columnList = "tournament_id")
})
@SuppressWarnings("java:S2160")
public class RegistrationReview extends Element {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tournament_id", nullable = false)
    private Tournament tournament;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "club_id")
    private Club club;

    /** Existing team whose capacity is reserved while this request is pending. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reserved_team_id")
    private Team reservedTeam;

    @Column(name = "id_card", nullable = false)
    @Convert(converter = StringCryptoConverter.class)
    private String idCard;

    @Column(name = "participant_name", nullable = false)
    @Convert(converter = StringCryptoConverter.class)
    private String participantName;

    @Column(name = "participant_lastname", nullable = false)
    @Convert(converter = StringCryptoConverter.class)
    private String participantLastname;

    @Column(name = "new_club_name")
    @Convert(converter = StringCryptoConverter.class)
    private String newClubName;

    @Column(name = "new_club_city")
    @Convert(converter = StringCryptoConverter.class)
    private String newClubCity;

    @Column(name = "new_club_country")
    @Convert(converter = StringCryptoConverter.class)
    private String newClubCountry;

    @Column(name = "requested_role", nullable = false)
    @Enumerated(EnumType.STRING)
    private RoleType requestedRole;

    @Column(name = "team_preference")
    @Convert(converter = StringCryptoConverter.class)
    private String teamPreference;

    /** Optional contact email shown to organizers during review only. */
    @Column(name = "contact_email")
    @Convert(converter = StringCryptoConverter.class)
    private String contactEmail;

    /** Optional contact phone shown to organizers during review only. */
    @Column(name = "contact_phone")
    @Convert(converter = StringCryptoConverter.class)
    private String contactPhone;

    @Column(name = "status", nullable = false)
    @Enumerated(EnumType.STRING)
    private RegistrationReviewStatus status = RegistrationReviewStatus.PENDING;

    @Column(name = "processed_at")
    private LocalDateTime processedAt;

    @Column(name = "processed_by")
    @Convert(converter = StringCryptoConverter.class)
    private String processedBy;

    public Tournament getTournament() {
        return tournament;
    }

    public void setTournament(Tournament tournament) {
        this.tournament = tournament;
    }

    public Club getClub() {
        return club;
    }

    public void setClub(Club club) {
        this.club = club;
    }

    public Team getReservedTeam() {
        return reservedTeam;
    }

    public void setReservedTeam(Team reservedTeam) {
        this.reservedTeam = reservedTeam;
    }

    public String getIdCard() {
        return idCard;
    }

    public void setIdCard(String idCard) {
        this.idCard = idCard;
    }

    public String getParticipantName() {
        return participantName;
    }

    public void setParticipantName(String participantName) {
        this.participantName = participantName;
    }

    public String getParticipantLastname() {
        return participantLastname;
    }

    public void setParticipantLastname(String participantLastname) {
        this.participantLastname = participantLastname;
    }

    public String getNewClubName() {
        return newClubName;
    }

    public void setNewClubName(String newClubName) {
        this.newClubName = newClubName;
    }

    public String getNewClubCity() {
        return newClubCity;
    }

    public void setNewClubCity(String newClubCity) {
        this.newClubCity = newClubCity;
    }

    public String getNewClubCountry() {
        return newClubCountry;
    }

    public void setNewClubCountry(String newClubCountry) {
        this.newClubCountry = newClubCountry;
    }

    public RoleType getRequestedRole() {
        return requestedRole;
    }

    public void setRequestedRole(RoleType requestedRole) {
        this.requestedRole = requestedRole;
    }

    public String getTeamPreference() {
        return teamPreference;
    }

    public void setTeamPreference(String teamPreference) {
        this.teamPreference = teamPreference;
    }

    public String getContactEmail() {
        return contactEmail;
    }

    public void setContactEmail(String contactEmail) {
        this.contactEmail = contactEmail;
    }

    public String getContactPhone() {
        return contactPhone;
    }

    public void setContactPhone(String contactPhone) {
        this.contactPhone = contactPhone;
    }

    public RegistrationReviewStatus getStatus() {
        return status;
    }

    public LocalDateTime getProcessedAt() {
        return processedAt;
    }

    public String getProcessedBy() {
        return processedBy;
    }

    /**
     * Records a single final decision. Callers must hold a database lock and
     * persist this decision in the same transaction as its side effects.
     */
    public void process(RegistrationReviewStatus decision, String actor, LocalDateTime timestamp) {
        if (status != RegistrationReviewStatus.PENDING) {
            throw new IllegalStateException("Registration request has already been processed.");
        }
        if (decision != RegistrationReviewStatus.APPROVED && decision != RegistrationReviewStatus.REJECTED) {
            throw new IllegalArgumentException("The decision must be approved or rejected.");
        }
        if (actor == null || actor.isBlank() || timestamp == null) {
            throw new IllegalArgumentException("The processing user and time are required.");
        }
        status = decision;
        processedBy = actor;
        processedAt = timestamp;
        // Contact data is only for organizer review; do not keep it after decision.
        contactEmail = null;
        contactPhone = null;
    }
}
