package com.softwaremagico.kt.rest.exceptions;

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

import com.softwaremagico.kt.core.exceptions.RegistrationTeamFullException;
import com.softwaremagico.kt.core.exceptions.ValidateBadRequestException;
import org.springframework.http.HttpStatus;
import org.testng.Assert;
import org.testng.annotations.Test;

@Test(groups = "restServicesUnit")
public class RegistrationExceptionAdviceTest {
    @Test
    public void returnsConflictWithStableCodeForAFullTeam() {
        final var response = new ExceptionControllerAdvice().registrationTeamFull(new RegistrationTeamFullException());
        Assert.assertEquals(response.getStatusCode(), HttpStatus.CONFLICT);
        Assert.assertEquals(((ErrorResponse) response.getBody()).getCode(), "registration_team_full");
    }

    @Test
    public void returnsBadRequestForValidationFailures() {
        final var response = new ExceptionControllerAdvice().validationError(
                new ValidateBadRequestException(getClass(), "Invalid registration"));
        Assert.assertEquals(response.getStatusCode(), HttpStatus.BAD_REQUEST);
    }
}
