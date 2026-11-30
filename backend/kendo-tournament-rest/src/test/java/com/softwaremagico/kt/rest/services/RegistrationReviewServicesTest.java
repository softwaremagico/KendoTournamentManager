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

import com.softwaremagico.kt.core.services.RegistrationReviewDecisionService;
import com.softwaremagico.kt.core.services.RegistrationReviewQueryService;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import org.mockito.Mockito;
import org.testng.annotations.Test;

@Test(groups = "restServicesUnit")
public class RegistrationReviewServicesTest {

    @Test
    public void forwardsDecisionWithAuthenticatedUser() {
        final RegistrationReviewQueryService queries = Mockito.mock(RegistrationReviewQueryService.class);
        final RegistrationReviewDecisionService decisions = Mockito.mock(RegistrationReviewDecisionService.class);
        final RegistrationReviewServices service = new RegistrationReviewServices(queries, decisions);

        service.approve(9, () -> "editor");
        service.reject(10, () -> "editor");

        Mockito.verify(decisions).decide(9, RegistrationReviewStatus.APPROVED, "editor");
        Mockito.verify(decisions).decide(10, RegistrationReviewStatus.REJECTED, "editor");
    }

    @Test
    public void forwardsStatusFilter() {
        final RegistrationReviewQueryService queries = Mockito.mock(RegistrationReviewQueryService.class);
        final RegistrationReviewDecisionService decisions = Mockito.mock(RegistrationReviewDecisionService.class);
        final RegistrationReviewServices service = new RegistrationReviewServices(queries, decisions);

        service.list(RegistrationReviewStatus.PENDING);
        Mockito.verify(queries).list(RegistrationReviewStatus.PENDING);
    }
}
