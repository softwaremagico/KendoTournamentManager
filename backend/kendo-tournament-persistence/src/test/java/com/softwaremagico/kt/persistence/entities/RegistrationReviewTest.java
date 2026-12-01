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

import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import com.softwaremagico.kt.persistence.values.RoleType;
import com.softwaremagico.kt.persistence.values.TournamentType;
import java.time.LocalDateTime;
import org.testng.Assert;
import org.testng.annotations.Test;

@Test(groups = "entityBeans")
public class RegistrationReviewTest {

    @Test
    public void newReviewIsPendingAndRetainsSubmittedData() {
        final RegistrationReview review = new RegistrationReview();
        review.setIdCard("1234");
        review.setParticipantName("Ada");
        review.setParticipantLastname("Example");
        review.setRequestedRole(RoleType.COMPETITOR);
        review.setTeamPreference("Team A");

        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.PENDING);
        Assert.assertEquals(review.getIdCard(), "1234");
        Assert.assertEquals(review.getParticipantName(), "Ada");
        Assert.assertEquals(review.getParticipantLastname(), "Example");
        Assert.assertEquals(review.getRequestedRole(), RoleType.COMPETITOR);
        Assert.assertEquals(review.getTeamPreference(), "Team A");
        Assert.assertNull(review.getProcessedAt());
        Assert.assertNull(review.getProcessedBy());
    }

    @Test
    public void decisionRecordsActorAndTimeOnlyOnce() {
        final RegistrationReview review = new RegistrationReview();
        review.setContactEmail("ada@example.com");
        review.setContactPhone("+34 600 123 456");
        final LocalDateTime timestamp = LocalDateTime.of(2026, 11, 30, 10, 30);
        review.process(RegistrationReviewStatus.APPROVED, "editor", timestamp);

        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.APPROVED);
        Assert.assertEquals(review.getProcessedAt(), timestamp);
        Assert.assertEquals(review.getProcessedBy(), "editor");
        Assert.assertNull(review.getContactEmail());
        Assert.assertNull(review.getContactPhone());
        Assert.expectThrows(IllegalStateException.class,
                () -> review.process(RegistrationReviewStatus.REJECTED, "other", timestamp));
        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.APPROVED);
    }

    @Test
    public void rejectsIncompleteAndNonFinalDecisions() {
        final RegistrationReview review = new RegistrationReview();
        final LocalDateTime timestamp = LocalDateTime.of(2026, 11, 30, 10, 30);
        Assert.expectThrows(IllegalArgumentException.class,
                () -> review.process(RegistrationReviewStatus.PENDING, "editor", timestamp));
        Assert.expectThrows(IllegalArgumentException.class,
                () -> review.process(null, "editor", timestamp));
        Assert.expectThrows(IllegalArgumentException.class,
                () -> review.process(RegistrationReviewStatus.REJECTED, " ", timestamp));
        Assert.expectThrows(IllegalArgumentException.class,
                () -> review.process(RegistrationReviewStatus.REJECTED, "editor", null));
        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.PENDING);
    }

    @Test
    public void retainsProposedClubTeamAndRejectionDetails() {
        final RegistrationReview review = new RegistrationReview();
        final Tournament tournament = new Tournament("Cup", 1, 2, TournamentType.LEAGUE, "editor");
        final Club club = new Club("Club", "Spain", "Madrid");
        final Team team = new Team("Team A", tournament);
        review.setTournament(tournament);
        review.setClub(club);
        review.setReservedTeam(team);
        review.setNewClubName("New Club");
        review.setNewClubCity("Madrid");
        review.setNewClubCountry("Spain");
        Assert.assertSame(review.getTournament(), tournament);
        Assert.assertSame(review.getClub(), club);
        Assert.assertSame(review.getReservedTeam(), team);
        Assert.assertEquals(review.getNewClubName(), "New Club");
        Assert.assertEquals(review.getNewClubCity(), "Madrid");
        Assert.assertEquals(review.getNewClubCountry(), "Spain");
        final LocalDateTime timestamp = LocalDateTime.of(2026, 11, 30, 12, 0);
        review.process(RegistrationReviewStatus.REJECTED, "editor", timestamp);
        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.REJECTED);
        Assert.assertEquals(review.getProcessedBy(), "editor");
        Assert.assertEquals(review.getProcessedAt(), timestamp);
    }
}
