package com.softwaremagico.kt.rest.services;

/*-
 * #%L
 * Kendo Tournament Manager (Rest)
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

import com.softwaremagico.kt.core.controller.models.RegistrationReviewDTO;
import com.softwaremagico.kt.core.services.RegistrationReviewDecisionService;
import com.softwaremagico.kt.core.services.RegistrationReviewQueryService;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import java.security.Principal;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Organizer-only access to public registration requests.
 */
@RestController
@RequestMapping("/registration-reviews")
@PreAuthorize("hasAnyAuthority(@securityService.editorPrivilege, @securityService.adminPrivilege, "
        + "@securityService.superAdminPrivilege)")
public class RegistrationReviewServices {
    private final RegistrationReviewQueryService queries;
    private final RegistrationReviewDecisionService decisions;

    public RegistrationReviewServices(RegistrationReviewQueryService queries, RegistrationReviewDecisionService decisions) {
        this.queries = queries;
        this.decisions = decisions;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public List<RegistrationReviewDTO> list(@RequestParam(name = "status", required = false) RegistrationReviewStatus status) {
        return queries.list(status);
    }

    @PostMapping("/{id}/approve")
    public void approve(@PathVariable("id") Integer id, Principal principal) {
        decisions.decide(id, RegistrationReviewStatus.APPROVED, principal.getName());
    }

    @PostMapping("/{id}/reject")
    public void reject(@PathVariable("id") Integer id, Principal principal) {
        decisions.decide(id, RegistrationReviewStatus.REJECTED, principal.getName());
    }
}
