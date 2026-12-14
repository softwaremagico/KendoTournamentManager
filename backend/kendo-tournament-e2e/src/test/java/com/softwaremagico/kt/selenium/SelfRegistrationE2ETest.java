package com.softwaremagico.kt.selenium;

/*-
 * #%L
 * Kendo Tournament Manager (End-to-End Tests)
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

import com.softwaremagico.kt.selenium.pages.ClubPage;
import com.softwaremagico.kt.selenium.pages.FightPage;
import com.softwaremagico.kt.selenium.pages.LoginPage;
import com.softwaremagico.kt.selenium.pages.RegistrationPage;
import com.softwaremagico.kt.selenium.pages.TournamentPage;
import com.softwaremagico.kt.selenium.components.Table;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.testng.Assert;
import org.testng.annotations.AfterClass;
import org.testng.annotations.AfterMethod;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

/**
 * Exercises the public self-registration form with unauthenticated browsers and
 * checks that the generated roles and teams allow a league and a championship
 * to be fought to completion.
 */
public class SelfRegistrationE2ETest {
    private static final String COMPETITOR = "COMPETITOR";
    private static final String REFEREE = "REFEREE";
    private static final String WINNING_TEAM = "Team 1";
    private static final int LEAGUE_TEAM_SIZE = 2;
    private static final int CHAMPIONSHIP_TEAM_SIZE = 3;
    private static final int CHAMPIONSHIP_TEAM_COUNT = 8;

    private WebDriver administrator;
    private WebDriverClient adminClient;
    private WebDriver guest;
    private String identifier;
    private String club;

    @BeforeClass
    public void setUp() {
        administrator = ChromeDriverFactory.create(Boolean.parseBoolean(System.getProperty("selenium.headless", "true")));
        adminClient = new WebDriverClient(administrator);
        final LoginPage login = new LoginPage(adminClient);
        login.open(AdvancedBrowserTest.URL);
        login.login(System.getProperty("selenium.username", "e2e-admin@test.local"), AdvancedBrowserTest.PASSWORD);
        identifier = Long.toString(System.currentTimeMillis());
        club = "Self Registration Club " + identifier;
        final ClubPage clubs = new ClubPage(adminClient);
        clubs.open(AdvancedBrowserTest.URL);
        clubs.create(club, "Spain", "Madrid");
    }

    @AfterMethod(alwaysRun = true)
    public void closeGuest() {
        if (guest != null) {
            guest.quit();
            guest = null;
        }
    }

    @AfterClass(alwaysRun = true)
    public void tearDown() {
        if (administrator != null) {
            administrator.quit();
        }
    }

    @Test
    public void registrationCanDisableTeamSelectionPerTournament() {
        final String tournamentName = "No team choice " + identifier;
        final String name = "NoTeamChoice" + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(tournamentName, LEAGUE_TEAM_SIZE);
        final int id = tournamentId(tournamentName);
        tournaments.open(AdvancedBrowserTest.URL);
        final String link = tournaments.disableRegistrationTeamSelection(tournamentName);
        final RegistrationPage registration = openGuest(link);
        registration.assertInvitationAccepted();
        Assert.assertTrue(guest.findElements(By.id("registration-new-team")).isEmpty());
        Assert.assertTrue(guest.findElements(By.id("registration-existing-team")).isEmpty());
        registration.registerWithExistingClub(name, "Player", "NOTEAM" + identifier, club, "Competitor", null);
        final Map<String, Object> review = list(adminGet("/registration-reviews?status=PENDING")).stream()
                .filter(item -> name.equals(item.get("participantName"))).findFirst().orElseThrow();
        Assert.assertNull(review.get("teamPreference"));
        decideReview(id, name, "approve");
        Assert.assertEquals(roleTypes(id, name), List.of(COMPETITOR));
    }

    @Test
    public void concurrentApprovalsAcrossTournamentsReuseOneIdentity() {
        final String firstTournament = "Identity race A " + identifier;
        final String secondTournament = "Identity race B " + identifier;
        final String firstName = "IdentityRace" + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(firstTournament, LEAGUE_TEAM_SIZE);
        final int firstId = tournamentId(firstTournament);
        tournaments.open(AdvancedBrowserTest.URL);
        final String firstLink = tournaments.openRegistrationQrLink(firstTournament);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(secondTournament, LEAGUE_TEAM_SIZE);
        final int secondId = tournamentId(secondTournament);
        tournaments.open(AdvancedBrowserTest.URL);
        final String secondLink = tournaments.openRegistrationQrLink(secondTournament);
        final RegistrationPage registration = openGuest(firstLink);
        registration.registerWithExistingClub(firstName, "Player", "IDENTITY" + identifier,
                club, "Competitor", "Identity Team A");
        registration.open(secondLink);
        registration.registerWithExistingClub(firstName, "Player", "IDENTITY" + identifier,
                club, "Competitor", "Identity Team B");
        Assert.assertEquals(participantCount(firstName), 0);
        final List<Integer> ids = list(adminGet("/registration-reviews?status=PENDING")).stream()
                .filter(item -> firstName.equals(item.get("participantName")))
                .map(item -> number(item, "id")).toList();
        Assert.assertEquals(ids.size(), 2);
        @SuppressWarnings("unchecked")
        final List<Number> statuses = (List<Number>) ((JavascriptExecutor) administrator).executeAsyncScript("""
                const [ids, done] = arguments;
                const config = window.__config || __config;
                const csrf = (document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/) || [])[1] || '';
                const headers = {'X-XSRF-TOKEN': csrf};
                Promise.all(ids.map(id => fetch(config.backendUrl + '/registration-reviews/' + id + '/approve', {
                  method:'POST', credentials:'include', headers
                }).then(r => r.status))).then(done).catch(() => done([]));
                """, ids);
        Assert.assertEquals(statuses.stream().map(Number::intValue).sorted().toList(), List.of(200, 200));
        Assert.assertEquals(participantCount(firstName), 1, "The same identity must be created only once.");
        Assert.assertEquals(roleTypes(firstId, firstName), List.of(COMPETITOR));
        Assert.assertEquals(roleTypes(secondId, firstName), List.of(COMPETITOR));
    }

    @Test
    public void concurrentRenewalsIssueDistinctVersionsAndRevokePreviousLinks() {
        final String tournamentName = "Concurrent renewal " + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(tournamentName, LEAGUE_TEAM_SIZE);
        final int id = tournamentId(tournamentName);
        tournaments.open(AdvancedBrowserTest.URL);
        final String previous = tournaments.openRegistrationQrLink(tournamentName);
        @SuppressWarnings("unchecked")
        final Map<String, Object> result = (Map<String, Object>) ((JavascriptExecutor) administrator).executeAsyncScript("""
                const [id, previous, clubName, suffix, done] = arguments;
                const config = window.__config || __config;
                const csrf = (document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/) || [])[1] || '';
                const headers = {'X-XSRF-TOKEN': csrf};
                const token = link => new URLSearchParams(new URL(link).hash.split('?')[1]).get('invitation');
                const configStatus = ticket => fetch(config.backendUrl + '/registration/public/configuration', {
                  headers: {'X-Registration-Invitation': ticket}
                }).then(r => r.status);
                const renew = () => fetch(config.backendUrl + '/qr/registration/tournament/' + id + '/renew', {
                  method: 'POST', credentials:'include', headers
                }).then(async r => ({status:r.status, body:await r.json()}));
                Promise.all([renew(), renew()]).then(async responses => {
                  if (responses.some(r => r.status !== 200)) { done({responses}); return; }
                  const tickets = responses.map(r => token(r.body.content));
                  const versions = tickets.map(t => JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
                    .sub.split(':').pop());
                  const statuses = await Promise.all([...tickets, token(previous)].map(configStatus));
                  const active = tickets[statuses.findIndex(status => status === 200)];
                  const configuration = await fetch(config.backendUrl + '/registration/public/configuration', {
                    headers: {'X-Registration-Invitation': active}
                  }).then(r => r.json());
                  const club = configuration.clubs.find(c => c.name === clubName);
                  if (!club) { done({error:'Existing club not found'}); return; }
                 let address = 0;
                 const proxy = window.location.origin + '/e2e-registration-proxy'
                   + new URL(config.backendUrl).pathname;
                 const submit = name => fetch(proxy + '/registration/public/register', {
                   method:'POST', headers:{'Content-Type':'application/json', 'X-Registration-Invitation':active,
                     'X-Forwarded-For':'192.0.2.' + (++address)},
                    body:JSON.stringify({clubId:club.id, idCard:name + suffix, name, lastname:'Player', roles:['COMPETITOR']})
                  }).then(r => r.status);
                  const [submissionStatus, renewal] = await Promise.all([submit('Race'), renew()]);
                  const revokedSubmissionStatus = await submit('Revoked');
                  done({versions, statuses, submissionStatus, renewalStatus:renewal.status, revokedSubmissionStatus});
                }).catch(e => done({error:String(e)}));
                """, id, previous, club, identifier);
        Assert.assertNull(result.get("error"), String.valueOf(result));
        @SuppressWarnings("unchecked")
        final List<String> versions = (List<String>) result.get("versions");
        Assert.assertEquals(versions.size(), 2, String.valueOf(result));
        Assert.assertNotEquals(versions.getFirst(), versions.getLast(), "Concurrent renewals must issue distinct versions.");
        @SuppressWarnings("unchecked")
        final List<Number> statuses = (List<Number>) result.get("statuses");
        Assert.assertEquals(statuses.stream().filter(status -> status.intValue() == 200).count(), 1L);
        Assert.assertEquals(statuses.getLast().intValue(), 400, "The original invitation must be revoked.");
        Assert.assertEquals(number(result, "renewalStatus"), 200);
        Assert.assertTrue(List.of(200, 400).contains(number(result, "submissionStatus")),
                "A concurrent submission must either commit before renewal or be rejected: " + result);
        Assert.assertEquals(number(result, "revokedSubmissionStatus"), 400,
                "A request made after renewal completes must reject the old invitation.");
    }

    @Test
    public void proposedClubAndTeamAreCreatedOnlyOnApprovalAndCanBeJoined() {
        final String tournamentName = "Approval lifecycle " + identifier;
        final String clubName = "Approval club " + identifier;
        final String teamName = "Approval team " + identifier;
        final String first = "ApprovalFirst" + identifier;
        final String second = "ApprovalSecond" + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(tournamentName, LEAGUE_TEAM_SIZE);
        final int id = tournamentId(tournamentName);
        tournaments.open(AdvancedBrowserTest.URL);
        final String link = tournaments.openRegistrationQrLink(tournamentName);
        final RegistrationPage registration = openGuest(link);
        registration.registerWithNewClub(first, "Player", "LIFE1" + identifier, clubName, "Madrid", "Spain",
                "Competitor", teamName);
        Assert.assertFalse(clubExists(clubName));
        Assert.assertFalse(teamNames(id).contains(teamName));
        Assert.assertEquals(participantCount(first), 0);
        decideReview(id, first, "approve");
        Assert.assertTrue(clubExists(clubName));
        Assert.assertTrue(teamNames(id).contains(teamName));
        Assert.assertEquals(participantCount(first), 1);
        Assert.assertEquals(roleTypes(id, first), List.of(COMPETITOR));
        registration.open(link);
        registration.registerWithExistingTeam(second, "Player", "LIFE2" + identifier, clubName, teamName);
        Assert.assertEquals(participantCount(second), 0);
        decideReview(id, second, "approve");
        Assert.assertEquals(participantCount(second), 1);
        Assert.assertEquals(roleTypes(id, second), List.of(COMPETITOR));
        Assert.assertEquals(teamNames(id), List.of(teamName));
        assertMemberCounts(id, LEAGUE_TEAM_SIZE);
    }

    @Test
    public void sharedPendingProposalsAreCreatedOnceAndReservationsHideFullTeam() {
        final String tournamentName = "Shared proposals " + identifier;
        final String clubName = "Shared club " + identifier;
        final String teamName = "Shared team " + identifier;
        final String first = "SharedFirst" + identifier;
        final String second = "SharedSecond" + identifier;
        final String third = "SharedThird" + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(tournamentName, CHAMPIONSHIP_TEAM_SIZE);
        final int id = tournamentId(tournamentName);
        tournaments.open(AdvancedBrowserTest.URL);
        final String link = tournaments.openRegistrationQrLink(tournamentName);
        final RegistrationPage registration = openGuest(link);
        registration.registerWithNewClub(first, "Player", "SHARED1" + identifier, clubName, "Madrid", "Spain",
                "Competitor", teamName);
        registration.open(link);
        registration.assertDuplicateTeamNameRejected(clubName, teamName);
        registration.open(link);
        registration.registerWithExistingTeam(second, "Player", "SHARED2" + identifier, clubName, teamName);
        Assert.assertFalse(clubExists(clubName));
        Assert.assertFalse(teamNames(id).contains(teamName));
        Assert.assertEquals(participantCount(first), 0);
        Assert.assertEquals(participantCount(second), 0);
        decideReview(id, first, "approve");
        decideReview(id, second, "approve");
        Assert.assertEquals(list(adminGet("/clubs")).stream()
                .filter(item -> clubName.equalsIgnoreCase(String.valueOf(item.get("name")))).count(), 1L);
        Assert.assertEquals(teamNames(id), List.of(teamName));
        Assert.assertEquals(roleTypes(id, first), List.of(COMPETITOR));
        Assert.assertEquals(roleTypes(id, second), List.of(COMPETITOR));
        registration.open(link);
        registration.registerWithExistingTeam(third, "Player", "SHARED3" + identifier, clubName, teamName);
        Assert.assertEquals(participantCount(third), 0);
        registration.open(link);
        registration.assertTeamNotOffered(clubName, teamName);
    }

    @Test
    public void credentialFreeRegistrationReusesDataCreatesTeamsAndAppliesTheLastRole() {
        final String tournamentName = "Self Registration Rules " + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(tournamentName, LEAGUE_TEAM_SIZE);
        final int tournamentId = tournamentId(tournamentName);
        tournaments.open(AdvancedBrowserTest.URL);
        final String link = tournaments.openRegistrationQrLink(tournamentName);
        Assert.assertTrue(link.contains("/#/register?invitation="), "The generated link must open the public form.");

        final RegistrationPage registration = openGuest(link);
        registration.assertTeamSizeHint(LEAGUE_TEAM_SIZE);
        Assert.assertEquals(teamSize(tournamentId), LEAGUE_TEAM_SIZE);

        registration.open(link);
        registration.registerWithExistingClub("Repeated" + identifier, "Player", "SEL-A" + identifier,
                club, "Competitor", WINNING_TEAM);
        Assert.assertTrue(registration.successMessage().contains("Repeated" + identifier));
        Assert.assertEquals(participantCount("Repeated" + identifier), 0, "Pending requests must not create participants.");
        decideReview(tournamentId, "Repeated" + identifier, "approve");
        Assert.assertEquals(participantCount("Repeated" + identifier), 1);

        registration.open(link);
        registration.registerWithExistingTeam("Repeated" + identifier, "Player", "SEL-A" + identifier,
                club, WINNING_TEAM);
        decideReview(tournamentId, "Repeated" + identifier, "approve");
        Assert.assertEquals(participantCount("Repeated" + identifier), 1,
                "A second registration with the same ID card must reuse the participant.");
        Assert.assertEquals(roleTypes(tournamentId, "Repeated" + identifier), List.of(COMPETITOR));

        final String newClub = "New Self Registration Club " + identifier;
        registration.open(link);
        registration.registerWithNewClub("New Club Player" + identifier, "Player", "SEL-B" + identifier,
                newClub, "Valencia", "Spain", "Competitor", null);
        Assert.assertFalse(clubExists(newClub), "A pending request must not create its proposed club.");
        decideReview(tournamentId, "New Club Player" + identifier, "approve");
        Assert.assertTrue(clubExists(newClub), "A new club entered in the public form must be persisted.");
        Assert.assertEquals(participantCount("New Club Player" + identifier), 1);
        Assert.assertFalse(adminGet("/teams/tournaments/" + tournamentId).toString().contains("New Club Player" + identifier),
                "A competitor without a team preference must remain unassigned.");

        registration.open(link);
        registration.registerWithExistingClub("Changing Role" + identifier, "Player", "SEL-C" + identifier,
                club, "Referee", null);
        decideReview(tournamentId, "Changing Role" + identifier, "approve");
        Assert.assertEquals(roleTypes(tournamentId, "Changing Role" + identifier), List.of(REFEREE));
        registration.open(link);
        registration.registerWithExistingClub("Changing Role" + identifier, "Player", "SEL-C" + identifier,
                club, "Competitor", "Team 2");
        decideReview(tournamentId, "Changing Role" + identifier, "approve");
        Assert.assertEquals(roleTypes(tournamentId, "Changing Role" + identifier), List.of(COMPETITOR),
                "The last public role chosen by the participant must prevail.");

        registration.open(link);
        registration.registerWithExistingTeam("Fourth" + identifier, "Player", "SEL-D" + identifier,
                club, "Team 2");
        decideReview(tournamentId, "Fourth" + identifier, "approve");
        Assert.assertEquals(teamNames(tournamentId), List.of("Team 1", "Team 2"));
        Assert.assertFalse(adminGet("/teams/tournaments/" + tournamentId).toString().contains("New Club Player" + identifier),
                "The competitor must remain available for manual assignment.");

        final String renewedLink = tournaments.renewRegistrationQrLink(tournamentName);
        Assert.assertNotEquals(renewedLink, link, "Renewing the invitation must issue a new token.");
        registration.open(link);
        registration.assertInvitationRejected();
        guest.quit();
        guest = null;
        final RegistrationPage renewedRegistration = openGuest(renewedLink);
        Assert.assertEquals(teamSize(tournamentId), LEAGUE_TEAM_SIZE);
        renewedRegistration.assertInvitationAccepted();
        renewedRegistration.assertTeamSizeHint(LEAGUE_TEAM_SIZE);
    }

    @Test
    public void organizerCanRejectARequestAndInspectHistory() {
        final String tournamentName = "Self Registration Review " + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(tournamentName, LEAGUE_TEAM_SIZE);
        final int tournamentId = tournamentId(tournamentName);
        tournaments.open(AdvancedBrowserTest.URL);
        final String link = tournaments.openRegistrationQrLink(tournamentName);
        final RegistrationPage registration = openGuest(link);
        final String name = "Rejected" + identifier;
        registration.registerWithExistingClub(name, "Player", "REJ" + identifier, club, "Competitor", "Reject Team");

        adminClient.open(AdvancedBrowserTest.URL + "/#/administration/registration-reviews");
        final Table table = new Table(adminClient, "registration-reviews-table");
        table.waitUntilContainsText(name);
        table.selectRowContaining(name);
        adminClient.waitUntilClickable(By.id("registration-review-reject")).click();
        adminClient.newWait().until(driver -> !table.containsText(name));
        Assert.assertEquals(participantCount(name), 0, "Rejecting a request must not create a participant.");
        Assert.assertTrue(teamNames(tournamentId).isEmpty(), "Rejecting a request must not create a team.");

        new com.softwaremagico.kt.selenium.components.Dropdown(adminClient, "registration-review-status")
                .select("Rechazadas", "Rejected");
        table.waitUntilContainsText(name);
        Assert.assertFalse(adminClient.findVisible(By.id("registration-review-reject")).isEnabled());
    }

    @Test
    public void concurrentRequestsCannotReserveTheLastTeamPlaceTwice() {
        final String tournamentName = "Self Registration Race " + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(tournamentName, LEAGUE_TEAM_SIZE);
        tournaments.open(AdvancedBrowserTest.URL);
        final String link = tournaments.openRegistrationQrLink(tournamentName);
        final RegistrationPage registration = openGuest(link);
        registration.registerWithExistingClub("First" + identifier, "Player", "RACE-A" + identifier,
                club, "Competitor", "Race Team");

        @SuppressWarnings("unchecked")
        final Map<String, Object> result = (Map<String, Object>) ((JavascriptExecutor) guest).executeAsyncScript("""
                const [link, clubName, suffix, done] = arguments;
                const config = window.__config || __config;
                const token = new URLSearchParams(new URL(link).hash.split('?')[1]).get('invitation');
                const url = config.backendUrl + '/registration/public/';
                fetch(url + 'configuration', {headers:{'X-Registration-Invitation':token}})
                  .then(r => r.json()).then(async data => {
                    const club = data.clubs.find(c => c.name === clubName);
                    if (!club) { done({error:'Club not found'}); return; }
                     const proxy = window.location.origin + '/e2e-registration-proxy'
                       + new URL(config.backendUrl).pathname + '/registration/public/register';
                     const submit = n => fetch(proxy, {
                       method:'POST', headers:{'Content-Type':'application/json', 'X-Registration-Invitation':token,
                         'X-Forwarded-For': n === 'B' ? '192.0.2.21' : '192.0.2.22'},
                      body:JSON.stringify({clubId:club.id, idCard:'RACE-' + n + suffix,
                        name:'Race' + n + suffix, lastname:'Player', roles:['COMPETITOR'], teamPreference:'Race Team'})
                    }).then(async r => ({status:r.status, body:await r.text()}));
                    const responses = await Promise.all([submit('B'), submit('C')]);
                    done({responses});
                  }).catch(e => done({error:String(e)}));
                """, link, club, identifier);
        Assert.assertNull(result.get("error"), "Concurrent requests failed: " + result.get("error"));
        @SuppressWarnings("unchecked")
        final List<Map<String, Object>> responses = (List<Map<String, Object>>) result.get("responses");
        Assert.assertEquals(responses.stream().map(response -> number(response, "status")).sorted().toList(),
                List.of(200, 409), "Exactly one applicant must receive the last place: " + responses);
        Assert.assertTrue(responses.stream().filter(response -> number(response, "status") == 409)
                .allMatch(response -> String.valueOf(response.get("body")).contains("registration_team_full")));
    }

    @Test
    public void revokedLockedAndInvalidInvitationsAreRejected() {
        final String renewedName = "Self Registration Renewed " + identifier;
        final String lockedName = "Self Registration Locked " + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(renewedName, LEAGUE_TEAM_SIZE);
        tournaments.open(AdvancedBrowserTest.URL);
        final String firstLink = tournaments.openRegistrationQrLink(renewedName);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.renewRegistrationQrLink(renewedName);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(lockedName, LEAGUE_TEAM_SIZE);
        tournaments.open(AdvancedBrowserTest.URL);
        final String lockedLink = tournaments.openRegistrationQrLink(lockedName);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.lock(lockedName);

        final RegistrationPage registration = openGuest(firstLink);
        registration.assertInvitationRejected();
        registration.open(lockedLink);
        registration.assertInvitationRejected();
        registration.open(firstLink.replace("invitation=", "invitation=invalid"));
        registration.assertInvitationRejected();
    }

    @Test
    public void registeredTeamsCompleteALeagueAndAChampionshipWithDifferentTeamSizes() {
        final String leagueName = "Self Registration Playable League " + identifier;
        final String championshipName = "Self Registration Playable Cup " + identifier;
        final TournamentPage tournaments = new TournamentPage(adminClient);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createLeague(leagueName, LEAGUE_TEAM_SIZE);
        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.createChampionship(championshipName, CHAMPIONSHIP_TEAM_SIZE);
        final int leagueId = tournamentId(leagueName);
        final int championshipId = tournamentId(championshipName);
        Assert.assertEquals(teamSize(leagueId), LEAGUE_TEAM_SIZE);
        Assert.assertEquals(teamSize(championshipId), CHAMPIONSHIP_TEAM_SIZE);

        tournaments.open(AdvancedBrowserTest.URL);
        final String leagueLink = tournaments.openRegistrationQrLink(leagueName);
        final RegistrationPage leagueRegistration = openGuest(leagueLink);
        leagueRegistration.assertTeamSizeHint(LEAGUE_TEAM_SIZE);
        for (int index = 0; index < LEAGUE_TEAM_SIZE * 2; index++) {
            leagueRegistration.open(leagueLink);
            final String team = "Team " + (1 + index / LEAGUE_TEAM_SIZE);
            if (index % LEAGUE_TEAM_SIZE == 0) {
                leagueRegistration.registerWithExistingClub("League" + identifier + index, "Player",
                        "LGA" + identifier + index, club, "Competitor", team);
            } else {
                leagueRegistration.registerWithExistingTeam("League" + identifier + index, "Player",
                        "LGA" + identifier + index, club, team);
            }
            decideReview(leagueId, "League" + identifier + index, "approve");
        }
        Assert.assertEquals(teamNames(leagueId), List.of("Team 1", "Team 2"));
        assertMemberCounts(leagueId, LEAGUE_TEAM_SIZE);

        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.select(leagueName);
        tournaments.openFights();
        final FightPage leagueFights = new FightPage(adminClient);
        leagueFights.generateLeagueFights();
        Assert.assertTrue(leagueFights.getFightCount() > 0, "The league must generate fights from registered teams.");
        leagueFights.resolveAllFightsFor(WINNING_TEAM);
        Assert.assertNotNull(leagueFights.getWinner(), "The league must reach a final ranking.");

        tournaments.open(AdvancedBrowserTest.URL);
        final String championshipLink = tournaments.openRegistrationQrLink(championshipName);
        final RegistrationPage championshipRegistration = openGuest(championshipLink);
        championshipRegistration.assertTeamSizeHint(CHAMPIONSHIP_TEAM_SIZE);
        final int competitorCount = CHAMPIONSHIP_TEAM_COUNT * CHAMPIONSHIP_TEAM_SIZE;
        for (int index = 0; index < competitorCount; index++) {
            championshipRegistration.open(championshipLink);
            final String team = "Team " + (1 + index / CHAMPIONSHIP_TEAM_SIZE);
            if (index % CHAMPIONSHIP_TEAM_SIZE == 0) {
                championshipRegistration.registerWithExistingClub("Champion" + identifier + index, "Player",
                        "CHA" + identifier + index, club, "Competitor", team);
            } else {
                championshipRegistration.registerWithExistingTeam("Champion" + identifier + index, "Player",
                        "CHA" + identifier + index, club, team);
            }
            decideReview(championshipId, "Champion" + identifier + index, "approve");
        }
        Assert.assertEquals(teamNames(championshipId).size(), CHAMPIONSHIP_TEAM_COUNT);
        Assert.assertEquals(teamNames(championshipId).getFirst(), WINNING_TEAM);
        assertMemberCounts(championshipId, CHAMPIONSHIP_TEAM_SIZE);

        tournaments.open(AdvancedBrowserTest.URL);
        tournaments.select(championshipName);
        tournaments.openFights();
        final FightPage championshipFights = new FightPage(adminClient);
        championshipFights.generateChampionshipFights();
        Assert.assertTrue(championshipFights.getFightCount() > 0,
                "The championship must generate fights from registered teams.");
        championshipFights.resolveChampionshipFor(WINNING_TEAM);
        Assert.assertEquals(championshipFights.getWinner(), championshipFights.getResolvedWinningTeam(),
                "The championship must finish with the expected winner.");
    }

    private RegistrationPage openGuest(String link) {
        guest = ChromeDriverFactory.create(Boolean.parseBoolean(System.getProperty("selenium.headless", "true")));
        final RegistrationPage registration = new RegistrationPage(new WebDriverClient(guest));
        registration.open(link);
        Assert.assertNull(((JavascriptExecutor) guest).executeScript("return localStorage.getItem('.jwt');"),
                "A registrant must not have an authentication token.");
        Assert.assertTrue(new WebDriverClient(guest).findAll(By.id("login")).isEmpty(),
                "The public registration form must not redirect to login.");
        Assert.assertNull(((JavascriptExecutor) guest).executeScript("return localStorage.getItem('.jwt');"),
                "Registration must work without creating a JWT session.");
        return registration;
    }

    private int tournamentId(String name) {
        for (Map<String, Object> tournament : list(adminGet("/tournaments"))) {
            if (name.equals(tournament.get("name"))) {
                return number(tournament, "id");
            }
        }
        throw new AssertionError("No persisted tournament named " + name);
    }

    private int participantCount(String name) {
        return (int) list(adminGet("/participants")).stream()
                .filter(participant -> name.equalsIgnoreCase(String.valueOf(participant.get("name"))))
                .count();
    }

    private void decideReview(int tournamentId, String participantName, String decision) {
        final Map<String, Object> review = list(adminGet("/registration-reviews?status=PENDING")).stream()
                .filter(item -> number(item, "tournamentId") == tournamentId)
                .filter(item -> participantName.equals(item.get("participantName")))
                .findFirst()
                .orElseThrow(() -> new AssertionError("No pending request for " + participantName));
        final String path = "/registration-reviews/" + number(review, "id") + "/" + decision;
        @SuppressWarnings("unchecked")
        final Map<String, Object> response = (Map<String, Object>) ((JavascriptExecutor) administrator)
                .executeAsyncScript("""
                    const [path, done] = arguments;
                    const config = window.__config || __config;
                    const csrf = (document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/) || [])[1] || '';
                    fetch(config.backendUrl + path, {method:'POST', credentials:'include', headers: {
                      'X-XSRF-TOKEN': csrf
                    }}).then(async r => done({status:r.status,body:await r.text()}))
                      .catch(e => done({status:0,body:String(e)}));
                    """, path);
        Assert.assertEquals(number(response, "status"), 200, "POST " + path + " failed: " + response.get("body"));
    }

    private boolean clubExists(String name) {
        return list(adminGet("/clubs")).stream().anyMatch(item -> name.equalsIgnoreCase(String.valueOf(item.get("name"))));
    }

    private List<String> roleTypes(int tournamentId, String participantName) {
        return list(adminGet("/roles/tournaments/" + tournamentId)).stream()
                .filter(role -> participantName.equalsIgnoreCase(String.valueOf(participantName(role))))
                .map(role -> String.valueOf(role.get("roleType")))
                .sorted()
                .toList();
    }

    private Object participantName(Map<String, Object> role) {
        final Object participant = role.get("participant");
        return participant instanceof Map<?, ?> data ? data.get("name") : null;
    }

    private int teamSize(int tournamentId) {
        return number(list(adminGet("/tournaments")).stream()
                .filter(tournament -> number(tournament, "id") == tournamentId)
                .findFirst()
                .orElseThrow(() -> new AssertionError("Unknown tournament " + tournamentId)), "teamSize");
    }

    private List<String> teamNames(int tournamentId) {
        return list(adminGet("/teams/tournaments/" + tournamentId)).stream()
                .map(team -> String.valueOf(team.get("name")))
                .sorted(Comparator.naturalOrder())
                .toList();
    }

    private void assertMemberCounts(int tournamentId, int expectedSize) {
        for (Map<String, Object> team : list(adminGet("/teams/tournaments/" + tournamentId))) {
            @SuppressWarnings("unchecked")
            final List<Object> members = (List<Object>) team.get("members");
            Assert.assertEquals(members == null ? 0 : members.size(), expectedSize,
                    "Every generated team must respect the configured team size: " + team.get("name"));
        }
    }

    private Object adminGet(String path) {
        @SuppressWarnings("unchecked")
        final Map<String, Object> response = (Map<String, Object>) ((JavascriptExecutor) administrator)
                .executeAsyncScript("""
                    const [path, done] = arguments;
                    const config = window.__config || __config;
                    fetch(config.backendUrl + path, {credentials:'include'})
                    .then(async r => {const text = await r.text(); let data; try {data=JSON.parse(text)} catch {data=text}; done({status:r.status,body:data});})
                    .catch(e => done({status:0,body:String(e)}));
                    """, path);
        Assert.assertEquals(number(response, "status"), 200, "GET " + path + " failed: " + response.get("body"));
        return response.get("body");
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> list(Object value) {
        return (List<Map<String, Object>>) value;
    }

    private static int number(Map<String, Object> value, String field) {
        return ((Number) value.get(field)).intValue();
    }
}
