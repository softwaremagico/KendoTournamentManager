package com.softwaremagico.kt.selenium.pages;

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

import com.softwaremagico.kt.selenium.WebDriverClient;
import com.softwaremagico.kt.selenium.components.Dropdown;
import com.softwaremagico.kt.selenium.components.InputField;
import org.openqa.selenium.By;

import java.util.stream.Collectors;

/**
 * Page object for the credential-free self-registration form.
 */
public class RegistrationPage {
    private static final String COMPETITOR_ROLE = "Competitor";
    private static final String COMPETITOR_LABEL = "Competidor";
    private static final String REFEREE_LABEL = "Árbitro";

    private final WebDriverClient webDriverClient;

    public RegistrationPage(WebDriverClient webDriverClient) {
        this.webDriverClient = webDriverClient;
    }

    public void open(String link) {
        webDriverClient.open(link);
        // Hash-only navigations reuse the component, which would keep the
        // previous success screen instead of showing a fresh registration form.
        webDriverClient.refresh();
        webDriverClient.findVisible(By.id("registration-popup"));
        closeCookieConsent();
    }

    private void closeCookieConsent() {
        if (webDriverClient.findAll(By.id("cookies-button")).stream().anyMatch(element -> element.isDisplayed())) {
            webDriverClient.clickWizardryButton(By.id("cookies-button"));
            webDriverClient.waitUntilInvisible(By.id("cookies-button"));
        }
    }

    public void assertInvitationAccepted() {
        try {
            webDriverClient.findVisible(By.id("registration-name"));
        } catch (RuntimeException exception) {
            final String errors = webDriverClient.findAll(By.cssSelector(".registration-error")).stream()
                    .map(element -> element.getText()).collect(Collectors.joining(" | "));
            throw new AssertionError("Registration form was not shown. Errors: " + errors, exception);
        }
    }

    public void assertTeamSizeHint(int teamSize) {
        webDriverClient.clickByScript(By.cssSelector("#registration-new-team label"));
        final String hint = webDriverClient.findVisible(By.cssSelector("#registration-team-preference #description")).getText();
        if (!hint.contains(String.valueOf(teamSize))) {
            throw new AssertionError("The public form must advertise the configured team size " + teamSize + ": " + hint);
        }
    }

    public void assertInvitationRejected() {
        webDriverClient.findVisible(By.cssSelector(".registration-card.registration-error"));
    }

    public void registerWithExistingClub(String name, String lastname, String idCard, String clubName, String role,
                                         String teamPreference) {
        webDriverClient.clickByScript(By.cssSelector("#registration-existing-club label"));
        new Dropdown(webDriverClient, "registration-club").select(clubName);
        fillParticipant(name, lastname, idCard, role, teamPreference);
    }

    public void registerWithExistingTeam(String name, String lastname, String idCard, String clubName, String teamName) {
        webDriverClient.clickByScript(By.cssSelector("#registration-existing-club label"));
        new Dropdown(webDriverClient, "registration-club").select(clubName);
        new InputField(webDriverClient, "registration-name").setValue(name);
        new InputField(webDriverClient, "registration-lastname").setValue(lastname);
        new InputField(webDriverClient, "registration-id-card").setValue(idCard);
        new Dropdown(webDriverClient, "registration-role").select(COMPETITOR_LABEL, "competitor");
        webDriverClient.clickByScript(By.cssSelector("#registration-existing-team label"));
        new Dropdown(webDriverClient, "registration-team").select(teamName);
        webDriverClient.clickWizardryButton(By.id("registration-submit"));
        webDriverClient.findVisible(By.cssSelector(".registration-success"));
    }

    public void assertTeamNotOffered(String clubName, String teamName) {
        webDriverClient.clickByScript(By.cssSelector("#registration-existing-club label"));
        new Dropdown(webDriverClient, "registration-club").select(clubName);
        webDriverClient.clickByScript(By.cssSelector("#registration-existing-team label"));
        webDriverClient.findVisible(By.cssSelector("#registration-team input")).click();
        webDriverClient.findVisible(By.cssSelector("#registration-team .dropdown-open"));
        final var options = webDriverClient.findAll(By.cssSelector("#registration-team button[role='option']"));
        final var option = options.stream().filter(candidate -> candidate.getText().contains(teamName)).findFirst()
                .orElseThrow(() -> new AssertionError("A full team must remain visible: " + teamName));
        if (option.isEnabled()) {
            throw new AssertionError("A full team must be disabled: " + teamName);
        }
    }

    public void assertDuplicateTeamNameRejected(String clubName, String teamName) {
        webDriverClient.clickByScript(By.cssSelector("#registration-existing-club label"));
        new Dropdown(webDriverClient, "registration-club").select(clubName);
        new InputField(webDriverClient, "registration-name").setValue("Duplicate");
        new InputField(webDriverClient, "registration-lastname").setValue("Player");
        new InputField(webDriverClient, "registration-id-card").setValue("DUPLICATE");
        new Dropdown(webDriverClient, "registration-role").select(COMPETITOR_LABEL, "competitor");
        webDriverClient.clickByScript(By.cssSelector("#registration-new-team label"));
        new InputField(webDriverClient, "registration-team-preference").setValue(teamName.toUpperCase());
        webDriverClient.findVisible(By.cssSelector(".registration-error[role='alert']"));
        if (!webDriverClient.findVisible(By.id("registration-submit")).isEnabled()) {
            throw new AssertionError("The submit button must remain enabled for validation");
        }
        webDriverClient.findVisible(By.id("registration-submit")).click();
        webDriverClient.findVisible(By.cssSelector(".registration-error[role='alert'] ul li"));
    }

    public void registerWithNewClub(String name, String lastname, String idCard, String clubName, String city,
                                    String country, String role, String teamPreference) {
        webDriverClient.clickByScript(By.cssSelector("#registration-new-club label"));
        new InputField(webDriverClient, "registration-new-club-name").setValue(clubName);
        new InputField(webDriverClient, "registration-new-club-city").setValue(city);
        new InputField(webDriverClient, "registration-new-club-country").setValue(country);
        fillParticipant(name, lastname, idCard, role, teamPreference);
    }

    public String successMessage() {
        return webDriverClient.findVisible(By.cssSelector(".registration-success")).getText();
    }

    private void fillParticipant(String name, String lastname, String idCard, String role, String teamPreference) {
        new InputField(webDriverClient, "registration-name").setValue(name);
        new InputField(webDriverClient, "registration-lastname").setValue(lastname);
        new InputField(webDriverClient, "registration-id-card").setValue(idCard);
        final boolean competitor = COMPETITOR_ROLE.equalsIgnoreCase(role);
        new Dropdown(webDriverClient, "registration-role").select(
                competitor ? new String[]{COMPETITOR_LABEL, "competitor", "Competitor"}
                        : new String[]{REFEREE_LABEL, "referee", "Referee"});
        final By teamPreferenceLocator = By.id("registration-team-preference");
        if (competitor && !webDriverClient.findAll(By.id("registration-new-team")).isEmpty()) {
            if (!webDriverClient.findAll(By.id("registration-new-team")).isEmpty()) {
                webDriverClient.clickByScript(By.cssSelector("#registration-new-team label"));
            }
            webDriverClient.findVisible(teamPreferenceLocator);
            if (teamPreference != null && !teamPreference.isBlank()) {
                new InputField(webDriverClient, "registration-team-preference").setValue(teamPreference);
            }
        } else {
            webDriverClient.newWait().until(driver -> driver.findElements(teamPreferenceLocator).isEmpty());
        }
        webDriverClient.clickWizardryButton(By.id("registration-submit"));
        webDriverClient.findVisible(By.cssSelector(".registration-success"));
    }
}
