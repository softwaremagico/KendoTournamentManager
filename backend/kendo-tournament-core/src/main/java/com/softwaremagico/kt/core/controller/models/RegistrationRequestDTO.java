package com.softwaremagico.kt.core.controller.models;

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

import com.softwaremagico.kt.persistence.values.RoleType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.io.Serial;
import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

/** Payload accepted by the public self-registration endpoint. */
@SuppressWarnings("java:S2160")
public class RegistrationRequestDTO implements Serializable {

    @Serial
    private static final long serialVersionUID = -3054415405925517371L;

    private static final int MAX_FIELD_LENGTH = 255;
    private static final int MAX_PHONE_LENGTH = 20;

    /** Id of an existing club, or {@code null} to create a new one. */
    private Integer clubId;

    @Size(max = MAX_FIELD_LENGTH)
    private String newClubName;

    @Size(max = MAX_FIELD_LENGTH)
    private String newClubCity;

    @Size(max = MAX_FIELD_LENGTH)
    private String newClubCountry;

    @NotBlank
    @Size(max = MAX_FIELD_LENGTH)
    private String idCard;

    @NotBlank
    @Size(max = MAX_FIELD_LENGTH)
    private String name;

    @NotBlank
    @Size(max = MAX_FIELD_LENGTH)
    private String lastname;

    /** Only COMPETITOR and REFEREE are accepted. */
    @NotNull
    @Size(min = 1, max = 1)
    private List<RoleType> roles = new ArrayList<>();

    /** Optional team name; ignored when the tournament has {@code teamSize <= 1}. */
    @Size(max = MAX_FIELD_LENGTH)
    private String teamPreference;

    /** Whether the preference proposes a new team rather than joining one. */
    private boolean newTeam;

    public boolean isNewTeam() {
        return newTeam;
    }

    public void setNewTeam(boolean newTeam) {
        this.newTeam = newTeam;
    }

    /** Optional contact email, shown to organizers during review only. */
    @Size(max = MAX_FIELD_LENGTH)
    private String email;

    /** Optional contact phone, shown to organizers during review only. */
    @Size(max = MAX_PHONE_LENGTH)
    private String phone;

    public Integer getClubId() {
        return clubId;
    }

    public void setClubId(Integer clubId) {
        this.clubId = clubId;
    }

    public String getNewClubName() {
        return newClubName;
    }

    public String getNewClubCity() {
        return newClubCity;
    }

    public String getNewClubCountry() {
        return newClubCountry;
    }

    public void setNewClubName(String newClubName) {
        this.newClubName = newClubName;
    }

    public void setNewClubCity(String newClubCity) {
        this.newClubCity = newClubCity;
    }

    public void setNewClubCountry(String newClubCountry) {
        this.newClubCountry = newClubCountry;
    }

    public String getIdCard() {
        return idCard;
    }

    public void setIdCard(String idCard) {
        this.idCard = idCard;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getLastname() {
        return lastname;
    }

    public void setLastname(String lastname) {
        this.lastname = lastname;
    }

    public List<RoleType> getRoles() {
        return roles;
    }

    public void setRoles(List<RoleType> roles) {
        this.roles = roles;
    }

    public String getTeamPreference() {
        return teamPreference;
    }

    public void setTeamPreference(String teamPreference) {
        this.teamPreference = teamPreference;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }
}
