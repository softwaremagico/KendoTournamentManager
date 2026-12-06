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

import com.softwaremagico.kt.core.controller.models.LogDTO;
import com.softwaremagico.kt.logger.FrontendLogger;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Front-end logging endpoint. Only authenticated users can add entries; public pages do not use it.
 */
@RestController
@RequestMapping("/logger")
public class FrontendLoggerServices {

    private static final String LOGGING_AUTHORITIES =
            "hasAnyAuthority(@securityService.guestPrivilege, @securityService.viewerPrivilege, "
                    + "@securityService.editorPrivilege, @securityService.adminPrivilege, "
                    + "@securityService.participantPrivilege)";

    static String sanitize(Object parameter) {
        final String sanitized = parameter.toString().replaceAll("[\n\r\t]", "_");
        return sanitized.length() > LogDTO.MAX_MESSAGE_LENGTH
                ? sanitized.substring(0, LogDTO.MAX_MESSAGE_LENGTH) : sanitized;
    }

    @PreAuthorize(LOGGING_AUTHORITIES)
    @Operation(summary = "Register an action that must be logged.", security = @SecurityRequirement(name = "bearerAuth"))
    @PostMapping(value = "/info")
    @ResponseStatus(HttpStatus.OK)
    public void info(@Valid @RequestBody LogDTO log, HttpServletRequest request) {
        FrontendLogger.info(this.getClass(), sanitize(log.getMessage()));
    }

    @PreAuthorize(LOGGING_AUTHORITIES)
    @Operation(summary = "Register a warning that must be logged.", security = @SecurityRequirement(name = "bearerAuth"))
    @PostMapping(value = "/warning")
    @ResponseStatus(HttpStatus.OK)
    public void warning(@Valid @RequestBody LogDTO log, HttpServletRequest request) {
        FrontendLogger.warning(this.getClass(), sanitize(log.getMessage()));
    }

    @PreAuthorize(LOGGING_AUTHORITIES)
    @Operation(summary = "Register an error that must be logged.", security = @SecurityRequirement(name = "bearerAuth"))
    @PostMapping(value = "/error")
    @ResponseStatus(HttpStatus.OK)
    public void error(@Valid @RequestBody LogDTO log, HttpServletRequest request) {
        FrontendLogger.severe(this.getClass(), sanitize(log.getMessage()));
    }
}
