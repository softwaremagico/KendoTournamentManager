package com.softwaremagico.kt.selenium;

/*-
 * #%L
 * Kendo Tournament Manager (End-to-End Tests)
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

import com.softwaremagico.kt.selenium.pages.ClubPage;
import com.softwaremagico.kt.selenium.pages.FightPage;
import com.softwaremagico.kt.selenium.pages.ParticipantPage;
import com.softwaremagico.kt.selenium.pages.TournamentPage;
import com.softwaremagico.kt.selenium.pages.UserPage;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebElement;
import org.testng.Assert;
import org.testng.annotations.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Covers the tournament-day workflows that historically caused incidents but
 * were not exercised by the isolated E2E suite: correcting a score while
 * another screen is listening, a referee/device takeover in the middle of a
 * fight, rapid duplicate score submissions, and bulk CSV imports containing
 * invalid and duplicated rows.
 */
public class CriticalTournamentFlowsTest extends AdvancedBrowserTest {

    @Test
    public void correctedScorePropagatesOverWebSocketAndPersists() {
        seed("League", 2, 1);
        fights.generateLeagueFights();
        final WebDriverClient remote = openRemoteSession(editor("correction"));

        score(duel(0), 0, 1, "Men");
        remote.getWebDriverWait().until(browser -> countRemoteScores(remote, "M") == 1);

        // Undo the recorded hit and replace it with a different one. The other
        // screen must receive the removal and the new value over STOMP. The
        // left side renders its slots in reverse order, so slot 1 is score 0.
        score(duel(0), 0, 1, "Clear");
        remote.getWebDriverWait().until(browser -> countRemoteScores(remote, "M") == 0);
        score(duel(0), 0, 1, "Kote");
        remote.getWebDriverWait().until(browser -> countRemoteScores(remote, "K") == 1);
        Assert.assertEquals(countRemoteScores(remote, "M"), 0, "The removed MEN must disappear from the other screen.");

        finish(duel(0));
        reloadFights();
        Assert.assertEquals(list(persistedFights().getFirst().get("duels")).getFirst().get("competitor1Score"),
                List.of("KOTE"), "The corrected score must be persisted exactly once.");
    }

    @Test
    public void refereeDeviceTakeoverMidFightKeepsBothSessionsInSync() {
        seed("League", 2, 1);
        fights.generateLeagueFights();
        final WebDriverClient remote = openRemoteSession(editor("referee"));
        final FightPage remoteFights = new FightPage(remote);

        // Left side renders its slots in reverse order: slot 1 is score 0.
        score(duel(0), 0, 1, "Men");
        remoteFights.waitUntilContainsScore("M");

        // A second referee continues the same fight from another device.
        remoteFights.scoreFirstDuelSide(1, 0, "Kote");
        client.getWebDriverWait().until(browser -> fights.countScores("K") == 1 && fights.countScores("M") == 1);
        Assert.assertEquals(fights.countScores("M"), 1, "The hit recorded before the takeover must remain.");

        finish(duel(0));
        reloadFights();
        final Map<String, Object> duel = list(persistedFights().getFirst().get("duels")).getFirst();
        Assert.assertEquals(duel.get("competitor1Score"), List.of("MEN"));
        Assert.assertEquals(duel.get("competitor2Score"), List.of("KOTE"));
    }

    @Test
    public void rapidDuplicateScoreSubmissionsWriteOnlyOnce() {
        seed("League", 2, 1);
        fights.generateLeagueFights();
        holdDuelWrites();

        // The first write is held in flight while the same hit is submitted
        // again; the component guard must discard the repeated submission.
        chooseScore(duel(0), 0, 1, "Men");
        chooseScore(duel(0), 0, 1, "Men");
        // The HTTP client schedules the first request asynchronously: wait until
        // it is actually blocked before releasing it.
        client.getWebDriverWait().until(browser -> Boolean.TRUE.equals(((JavascriptExecutor) browser).executeScript(
                "return window.e2ePendingDuelWrites.length >= 1;")));
        releaseDuelWrites();
        try {
            client.getWebDriverWait().until(browser -> Boolean.TRUE.equals(((JavascriptExecutor) browser).executeScript(
                    "return window.e2eDuelWrites >= 1 && document.querySelectorAll('score .score-area[data-saving=\"true\"]').length === 0;")));
        } catch (org.openqa.selenium.TimeoutException exception) {
            final Object state = ((JavascriptExecutor) driver).executeScript("""
                    return JSON.stringify({
                      writes: window.e2eDuelWrites,
                      pending: window.e2ePendingDuelWrites.length,
                      saving: Array.from(document.querySelectorAll('score .score-area'))
                          .map(element => element.getAttribute('data-saving'))
                    });
                    """);
            Assert.fail("The duplicate-write guard did not settle: " + state);
        }
        Assert.assertEquals(((Number) ((JavascriptExecutor) driver).executeScript("return window.e2eDuelWrites")).intValue(), 1,
                "A repeated submission of the same hit must only reach the backend once.");

        reloadFights();
        Assert.assertEquals(list(persistedFights().getFirst().get("duels")).getFirst().get("competitor1Score"),
                List.of("MEN"), "A rapid second click must not record a second hit.");
    }

    @Test
    public void bulkCsvImportKeepsUniqueRowsAndRejectsInvalidAndDuplicateOnes() throws IOException {
        final String identifier = Long.toString(System.currentTimeMillis());
        final String club = "Bulk CSV Club " + identifier;
        final ClubPage clubs = new ClubPage(client);
        clubs.open(URL);
        clubs.create(club, "Spain", "Madrid");

        final int uniqueRows = 25;
        final List<String> lines = new ArrayList<>();
        lines.add("#name;lastname;idCard;club;clubCity");
        for (int index = 0; index < uniqueRows; index++) {
            lines.add("Bulk" + identifier + "P" + index + ";Player;BULK" + identifier + index + ";" + club + ";Madrid");
        }
        // Same identity card as the first row and a missing lastname: both must
        // be reported as failed rows without aborting the valid ones.
        lines.add("Bulk" + identifier + "Duplicate;Player;BULK" + identifier + "0;" + club + ";Madrid");
        lines.add("Bulk" + identifier + "Invalid;;BULK" + identifier + "X;" + club + ";Madrid");

            final Path csv = Files.createTempFile("e2e-bulk-" + identifier, ".csv");
            try {
                Files.writeString(csv, String.join("\n", lines) + "\n");
                final ParticipantPage participantsPage = new ParticipantPage(client);
                participantsPage.open(URL);
                // A failed batch reports the error and keeps the popup open; the
                // helper verifies the table still works by searching an existing
                // participant, then the API assertion below checks what persisted.
                final String sentinel = "Sentinel" + identifier;
                participantsPage.create(sentinel, "Player", "SENT" + identifier, club);
                participantsPage.importCsv(csv.toString(), sentinel, true);

            final List<Map<String, Object>> persisted = list(api("GET", "/participants", null));
            final long created = persisted.stream()
                    .filter(participant -> String.valueOf(participant.get("name")).startsWith("Bulk" + identifier))
                    .count();
            Assert.assertEquals(created, uniqueRows,
                    "Only the valid rows must be persisted; the duplicate and invalid rows must be rejected.");
            Assert.assertTrue(persisted.stream()
                    .noneMatch(participant -> ("Bulk" + identifier + "Duplicate").equals(participant.get("name"))),
                    "A duplicated identity card must not create a second participant.");
            Assert.assertTrue(persisted.stream()
                    .noneMatch(participant -> ("Bulk" + identifier + "Invalid").equals(participant.get("name"))),
                    "A row without lastname must not be persisted.");
        } finally {
            Files.deleteIfExists(csv);
        }
    }

    private String editor(String purpose) {
        final String username = "critical." + purpose + "." + System.currentTimeMillis() + "@test.local";
        final UserPage users = new UserPage(client);
        users.open(URL);
        // AdvancedBrowserTest.login authenticates with the shared password.
        users.create(username, PASSWORD);
        users.setEditorRole(username);
        // User administration navigated this browser away from the fight view.
        tournaments.open(URL);
        tournaments.select(tournament);
        tournaments.openFights();
        return username;
    }

    private WebDriverClient openRemoteSession(String username) {
        other = browser();
        login(other, username);
        final WebDriverClient remote = new WebDriverClient(other);
        final TournamentPage remoteTournaments = new TournamentPage(remote);
        remoteTournaments.open(URL);
        remoteTournaments.select(tournament);
        remoteTournaments.openFights();
        return remote;
    }

    private long countRemoteScores(WebDriverClient remote, String score) {
        return remote.findAll(By.cssSelector("duel .point-value")).stream()
                .filter(point -> point.getText().equals(score)).count();
    }

    private void chooseScore(WebElement duel, int side, int slot, String label) {
        client.dismissSuccessNotifications();
        final List<WebElement> slots = duel.findElements(By.cssSelector("user-score")).get(side)
                .findElements(By.cssSelector("score .score-area")).stream()
                .filter(WebElement::isDisplayed).toList();
        ((JavascriptExecutor) driver).executeScript("arguments[0].click();", slots.get(slot));
        final By option = By.xpath("//div[contains(@class,'mat-mdc-menu-panel')]//button[normalize-space()='" + label + "']");
        client.getWebDriverWait().until(browser -> {
            final List<WebElement> options = browser.findElements(option).stream().filter(WebElement::isDisplayed).toList();
            if (options.isEmpty()) {
                return false;
            }
            ((JavascriptExecutor) browser).executeScript("arguments[0].click();", options.getLast());
            return true;
        });
        client.waitUntilInvisible(By.cssSelector(".mat-mdc-menu-panel"));
    }

    private void holdDuelWrites() {
        ((JavascriptExecutor) driver).executeScript("""
                if (window.e2eDuelWriteTracking) {
                  return;
                }
                window.e2eDuelWriteTracking = true;
                window.e2eDuelWrites = 0;
                window.e2ePendingDuelWrites = [];
                // Angular 22 uses the fetch backend by default.
                const nativeFetch = window.fetch;
                window.e2eNativeDuelFetch = nativeFetch;
                window.fetch = function(url, init) {
                  const method = (init && init.method) || 'GET';
                  if (String(method).toUpperCase() === 'PUT' && String(url).includes('/duels')) {
                    return new Promise((resolve, reject) => {
                      window.e2ePendingDuelWrites.push({url: url, init: init, resolve: resolve, reject: reject});
                    });
                  }
                  return nativeFetch.apply(this, arguments);
                };
                """);
    }

    private void releaseDuelWrites() {
        ((JavascriptExecutor) driver).executeScript("""
                window.e2ePendingDuelWrites.splice(0).forEach(({url, init, resolve, reject}) => {
                  window.e2eDuelWrites++;
                  window.e2eNativeDuelFetch.call(window, url, init).then(resolve, reject);
                });
                """);
    }
}
