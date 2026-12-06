package com.softwaremagico.kt.rest.services;

/*-
 * #%L
 * Kendo Tournament Manager (Rest)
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

import com.softwaremagico.kt.core.controller.RegistrationController;
import com.softwaremagico.kt.core.controller.models.RegistrationConfigurationDTO;
import com.softwaremagico.kt.core.controller.models.RegistrationRequestDTO;
import com.softwaremagico.kt.core.controller.models.RegistrationResponseDTO;
import com.softwaremagico.kt.core.security.RegistrationInvitation;
import com.softwaremagico.kt.core.security.RegistrationTicketProvider;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.core.providers.TournamentProvider;
import com.softwaremagico.kt.core.services.RegistrationReviewSubmissionService;
import com.softwaremagico.kt.rest.exceptions.BadRequestException;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.Map;

/**
 * Credential-free registration endpoints. All of them are under
 * {@code /registration/public/**}, already covered by the security whitelist.
 * The signed invitation is the only authority: it carries the tenant and the
 * tournament, and its version is checked against the stored one so renewed
 * links stop working immediately. It is supplied in a header, never in the API
 * URL, and responses are marked {@code no-store}.
 */
@RestController
@RequestMapping("/registration")
public class RegistrationPublicService {

    public static final String INVITATION_HEADER = "X-Registration-Invitation";
    private static final int MAX_ID_CARD_LENGTH = 100;

    private final RegistrationTicketProvider registrationTicketProvider;

    private final TournamentProvider tournamentProvider;

    private final RegistrationController registrationController;

    private final RegistrationReviewSubmissionService submissions;

    @PostMapping(value = "/public/participant-lookup", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    @Transactional(readOnly = true)
    public Map<String, Object> lookupParticipant(@RequestHeader(name = INVITATION_HEADER) String invitation,
                                                 @RequestBody Map<String, String> request, HttpServletResponse response) {
        noStore(response);
        try {
            validate(invitation);
            final String idCard = request.get("idCard");
            if (idCard == null || idCard.isBlank() || idCard.length() > MAX_ID_CARD_LENGTH) {
                return Map.of();
            }
            return registrationController.findRegistrationParticipant(idCard.trim()).<Map<String, Object>>map(participant -> {
                final Map<String, Object> result = new HashMap<>();
                result.put("name", participant.getName());
                result.put("lastname", participant.getLastname());
                if (participant.getClub() != null) {
                    result.put("clubId", participant.getClub().getId());
                }
                return result;
            }).orElseGet(Map::of);
        } finally {
            TenantContext.clear();
        }
    }

    @Autowired
    public RegistrationPublicService(RegistrationTicketProvider registrationTicketProvider,
                                     TournamentProvider tournamentProvider,
                                     RegistrationController registrationController,
                                     RegistrationReviewSubmissionService submissions) {
        this.registrationTicketProvider = registrationTicketProvider;
        this.tournamentProvider = tournamentProvider;
        this.registrationController = registrationController;
        this.submissions = submissions;
    }

    @Operation(summary = "Gets the minimal configuration needed by the public registration form.")
    @GetMapping(value = "/public/configuration", produces = MediaType.APPLICATION_JSON_VALUE)
    public RegistrationConfigurationDTO getConfiguration(
            @RequestHeader(name = INVITATION_HEADER) String invitation, HttpServletResponse response) {
        noStore(response);
        try {
            final RegistrationInvitation decoded = validate(invitation);
            return registrationController.getConfiguration(decoded.tournamentId());
        } finally {
            TenantContext.clear();
        }
    }

    @Operation(summary = "Registers a participant in a tournament using a signed invitation.")
    @PostMapping(value = "/public/register", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public RegistrationResponseDTO register(@RequestHeader(name = INVITATION_HEADER) String invitation,
                                            @Valid @RequestBody RegistrationRequestDTO request,
                                            HttpServletResponse response) {
        noStore(response);
        try {
            final RegistrationInvitation decoded = validate(invitation);
            submissions.submit(decoded.tournamentId(), request, decoded.version());
            // Do not reveal whether the ID belongs to an existing participant.
            final RegistrationResponseDTO acknowledgement = new RegistrationResponseDTO();
            acknowledgement.setName(request.getName().trim());
            acknowledgement.setLastname(request.getLastname().trim());
            acknowledgement.setRoles(request.getRoles());
            acknowledgement.setPendingReview(true);
            return acknowledgement;
        } finally {
            TenantContext.clear();
        }
    }

    private void noStore(HttpServletResponse response) {
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store, no-cache, must-revalidate, max-age=0");
        response.setHeader(HttpHeaders.PRAGMA, "no-cache");
        response.setHeader(HttpHeaders.EXPIRES, "0");
    }

    private RegistrationInvitation validate(String invitation) {
        final RegistrationInvitation decoded = registrationTicketProvider.validateRegistrationTicket(invitation);
        if (decoded == null) {
            throw new BadRequestException(getClass(), "Invalid registration invitation.");
        }
        // Set the trusted tenant before any repository access.
        TenantContext.setTenantId(decoded.tenantId());
        final Tournament tournament = tournamentProvider.get(decoded.tournamentId()).orElseThrow(() ->
                new BadRequestException(getClass(), "Invalid registration invitation."));
        if (tournament.getRegistrationVersion() != decoded.version()) {
            throw new BadRequestException(getClass(), "This registration invitation has been revoked.");
        }
        return decoded;
    }
}
