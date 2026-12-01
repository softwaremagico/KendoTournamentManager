package com.softwaremagico.kt.core.services;

/*-
 * #%L
 * Kendo Tournament Manager (Core)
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

import com.softwaremagico.kt.persistence.entities.Club;
import com.softwaremagico.kt.core.providers.TeamProvider;
import com.softwaremagico.kt.persistence.entities.RegistrationReview;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.repositories.RegistrationReviewRepository;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import com.softwaremagico.kt.persistence.values.RoleType;
import com.softwaremagico.kt.persistence.values.TournamentType;
import java.util.List;
import org.mockito.Mockito;
import org.testng.Assert;
import org.testng.annotations.AfterMethod;
import org.testng.annotations.Test;

@Test(groups = "registrationTeamServiceTests")
public class RegistrationReviewQueryServiceTest {

    @AfterMethod(alwaysRun = true)
    public void clearTenant() {
        TenantContext.clear();
    }

    @Test
    public void scopesPendingRequestsAndMapsProposedClub() {
        TenantContext.setTenantId(3);
        final RegistrationReviewRepository reviews = Mockito.mock(RegistrationReviewRepository.class);
        final RegistrationReview review = new RegistrationReview();
        final Tournament tournament = new Tournament("Cup", 1, 3, TournamentType.LEAGUE, "editor");
        tournament.setId(7);
        review.setTournament(tournament);
        review.setIdCard("123");
        review.setParticipantName("Ada");
        review.setParticipantLastname("Example");
        review.setNewClubName("Proposed club");
        review.setNewClubCity("Madrid");
        review.setRequestedRole(RoleType.COMPETITOR);
        review.setContactEmail("ada@example.com");
        review.setContactPhone("+34 600 123 456");
        Mockito.when(reviews.findByTenantIdAndStatus(3, RegistrationReviewStatus.PENDING)).thenReturn(List.of(review));

        final var result = new RegistrationReviewQueryService(reviews, Mockito.mock(TeamProvider.class))
                .list(RegistrationReviewStatus.PENDING);

        Assert.assertEquals(result.size(), 1);
        Assert.assertEquals(result.getFirst().tournamentName(), "Cup");
        Assert.assertEquals(result.getFirst().clubName(), "Proposed club");
        Assert.assertEquals(result.getFirst().newClubCity(), "Madrid");
        Assert.assertEquals(result.getFirst().contactEmail(), "ada@example.com");
        Assert.assertEquals(result.getFirst().contactPhone(), "+34 600 123 456");
        Mockito.verify(reviews).findByTenantIdAndStatus(3, RegistrationReviewStatus.PENDING);
    }

    @Test
    public void mapsExistingClubAndScopesHistory() {
        TenantContext.setTenantId(4);
        final RegistrationReviewRepository reviews = Mockito.mock(RegistrationReviewRepository.class);
        final RegistrationReview review = new RegistrationReview();
        final Tournament tournament = new Tournament("Cup", 1, 3, TournamentType.LEAGUE, "editor");
        tournament.setId(7);
        final Club club = new Club("Existing", "Spain", "Madrid");
        club.setId(5);
        review.setTournament(tournament);
        review.setClub(club);
        Mockito.when(reviews.findAllByTenantId(4)).thenReturn(List.of(review));

        final var result = new RegistrationReviewQueryService(reviews, Mockito.mock(TeamProvider.class)).list(null);

        Assert.assertEquals(result.getFirst().clubName(), "Existing");
        Assert.assertEquals(result.getFirst().clubId(), Integer.valueOf(5));
        Mockito.verify(reviews).findAllByTenantId(4);
    }
}
