package com.softwaremagico.kt.persistence.entities;

/*
 * #%L
 * KendoTournamentManager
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

import com.softwaremagico.kt.persistence.encryption.BooleanCryptoConverter;
import com.softwaremagico.kt.persistence.encryption.LocalDateTimeCryptoConverter;
import com.softwaremagico.kt.persistence.encryption.StringCryptoConverter;
import com.softwaremagico.kt.security.AvailableRole;
import com.softwaremagico.kt.utils.IParticipantName;
import com.softwaremagico.kt.utils.NameUtils;
import com.softwaremagico.kt.utils.StringUtils;
import jakarta.persistence.Cacheable;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import org.hibernate.annotations.Cache;
import org.hibernate.annotations.CacheConcurrencyStrategy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.text.Collator;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * JPA entity representing any person registered in the system.
 * <p>
 * A participant may hold one or more {@link Role}s within a tournament (e.g.
 * competitor, referee, volunteer). Participants can optionally be granted
 * temporary authentication credentials so they can log in as a limited
 * {@code VIEWER} with access to their own fight schedule.
 * </p>
 * <p>
 * The entity implements both {@link UserDetails} (for Spring Security integration)
 * and {@link IAuthenticatedUser} (for the application's own JWT-based auth).
 * Participant accounts expire after {@value #TEMPORARY_PARTICIPANT_ACCOUNT_DURATION} days.
 * Temporary tokens (e.g. for QR-code access) are valid for
 * {@value #TEMPORARY_TOKEN_DURATION} seconds.
 * </p>
 * <p>
 * Sensitive fields (idCard, name, lastName) are encrypted at rest via
 * {@link com.softwaremagico.kt.persistence.encryption.StringCryptoConverter}.
 * </p>
 */
@Entity
@org.hibernate.annotations.Filter(name = "tenantFilter", condition = "tenant_id = :tenantId")
@Cacheable
@Cache(usage = CacheConcurrencyStrategy.READ_WRITE)
@Table(name = "participants", uniqueConstraints = {
        @UniqueConstraint(columnNames = {"tenant_id", "id_card"}),
        @UniqueConstraint(name = "uq_participant_identity_hash", columnNames = {"tenant_id", "id_card_hash"})},
        indexes = {
                @Index(name = "ind_club", columnList = "club"),
                @Index(name = "ind_token", columnList = "temporal_token"),
                @Index(name = "ind_participant_id_hash", columnList = "tenant_id,id_card_hash"),
        })
@SuppressWarnings("java:S2160")
public class Participant extends Element implements Comparable<Participant>, IParticipantName, UserDetails, IAuthenticatedUser {

    public static final String PARTICIPANT_ROLE = "participant";

    //Token expiration in seconds.
    private static final int TEMPORARY_TOKEN_DURATION = 5 * 60;

    //Account expiration in days.
    private static final int TEMPORARY_PARTICIPANT_ACCOUNT_DURATION = 365;
    private static final int TOKEN_LENGTH = 15;
    private static final int ID_CARD_HASH_LENGTH = 128;

    @Column(name = "id_card")
    @Convert(converter = StringCryptoConverter.class)
    private String idCard;

    @Column(name = "id_card_hash", length = ID_CARD_HASH_LENGTH)
    private String idCardHash;

    @Column(name = "name", nullable = false)
    @Convert(converter = StringCryptoConverter.class)
    private String name = "";

    @Column(name = "lastname", nullable = false)
    @Convert(converter = StringCryptoConverter.class)
    private String lastname = "";

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "club", nullable = false)
    private Club club;

    @Column(name = "has_avatar")
    @Convert(converter = BooleanCryptoConverter.class)
    private Boolean hasAvatar = false;

    @Column(name = "temporal_token", length = TOKEN_LENGTH, unique = true)
    private String temporalToken;

    @Column(name = "temporal_token_expiration")
    @Convert(converter = LocalDateTimeCryptoConverter.class)
    private LocalDateTime temporalTokenExpiration;

    @Column(name = "token", length = TOKEN_LENGTH)
    private String token;

    @Column(name = "account_expiration")
    @Convert(converter = LocalDateTimeCryptoConverter.class)
    private LocalDateTime accountExpiration;

    public Participant() {
        super();
    }


    public Participant(String idCard, String name, String lastname, Club club) {
        setName(name);
        setLastname(lastname);
        setIdCard(idCard);
        setClub(club);
    }

    public String getIdCard() {
        return idCard;
    }

    public void setIdCard(String value) {
        if (value != null) {
            idCard = value.replace("-", "").replace(" ", "").trim().toUpperCase();
            refreshIdCardHash();
        }
    }

    public void refreshIdCardHash() {
        idCardHash = com.softwaremagico.kt.persistence.encryption.SHA512HashGenerator.createHash(idCard);
    }

    public boolean isValid() {
        return !getName().isEmpty() && getIdCard() != null && !getIdCard().isEmpty();
    }

    @Override
    public String getName() {
        return name;
    }

    public void setName(String value) {
        name = StringUtils.setCase(value);
    }

    @Override
    public String getLastname() {
        return lastname;
    }

    public void setLastname(String value) {
        lastname = StringUtils.setCase(value);
    }

    public Club getClub() {
        return club;
    }

    public void setClub(Club club) {
        this.club = club;
    }

    public Boolean getHasAvatar() {
        return hasAvatar;
    }

    public void setHasAvatar(Boolean hasAvatar) {
        this.hasAvatar = hasAvatar;
    }

    /**
     * Compare participants avoiding accent problems.
     *
     * @param otherParticipant
     * @return
     */
    @Override
    public int compareTo(Participant otherParticipant) {
        final String string1 = this.lastname + " " + this.name;
        final String string2 = otherParticipant.lastname + " " + otherParticipant.name;

        // Ignore accents
        final Collator collator = Collator.getInstance(new Locale("es"));
        collator.setStrength(Collator.SECONDARY);
        collator.setDecomposition(Collator.FULL_DECOMPOSITION);

        final int comparison = collator.compare(string1, string2);
        if (comparison != 0) {
            return comparison;
        }
        if (this.getId() != null && otherParticipant.getId() != null) {
            return this.getId().compareTo(otherParticipant.getId());
        }
        return Integer.compare(System.identityHashCode(this), System.identityHashCode(otherParticipant));
    }

    /**
     * Identity equality is kept based on the entity id (see {@link Element#equals(Object)}),
     * as required to fulfil JPA/Hibernate entity semantics. This override only exists to comply
     * with the contract between {@link Comparable#compareTo(Object)} and {@link Object#equals(Object)}.
     */
    @Override
    public boolean equals(Object o) {
        return super.equals(o);
    }

    @Override
    public int hashCode() {
        return super.hashCode();
    }

    public String getToken() {
        return token;
    }

    public void setToken(String token) {
        this.token = token;
    }

    public String getTemporalToken() {
        return temporalToken;
    }

    public void setTemporalToken(String token) {
        this.temporalToken = token;
    }

    public LocalDateTime getTemporalTokenExpiration() {
        return temporalTokenExpiration;
    }

    public void setTemporalTokenExpiration(LocalDateTime tokenExpiration) {
        this.temporalTokenExpiration = tokenExpiration;
    }

    public LocalDateTime getAccountExpiration() {
        return accountExpiration;
    }

    public void setAccountExpiration(LocalDateTime accountExpiration) {
        this.accountExpiration = accountExpiration;
    }

    public void generateTemporalToken() {
        setTemporalToken(StringUtils.generateRandomToken(TOKEN_LENGTH));
        setTemporalTokenExpiration(LocalDateTime.now(ZoneId.systemDefault()).plusSeconds(TEMPORARY_TOKEN_DURATION));
    }

    public void generateToken() {
        setToken(StringUtils.generateRandomToken(TOKEN_LENGTH));
        setAccountExpiration(LocalDateTime.now(ZoneId.systemDefault()).plusDays(TEMPORARY_PARTICIPANT_ACCOUNT_DURATION));
    }

    @Override
    public String toString() {
        return NameUtils.getLastnameName(getLastname(), getName());
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return Collections.singleton(new SimpleGrantedAuthority(AvailableRole.PARTICIPANT.name()));
    }

    @Override
    public String getPassword() {
        return getToken();
    }

    @Override
    public String getUsername() {
        return getId() + "_" + getName() + "_" + getLastname();
    }

    @Override
    public boolean isAccountNonExpired() {
        return accountExpiration != null && LocalDateTime.now(ZoneId.systemDefault()).isBefore(accountExpiration);
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return accountExpiration != null && LocalDateTime.now(ZoneId.systemDefault()).isBefore(accountExpiration);
    }

    @Override
    public boolean isEnabled() {
        return true;
    }

    @Override
    public Set<String> getRoles() {
        return new HashSet<>(List.of(PARTICIPANT_ROLE));
    }
}
