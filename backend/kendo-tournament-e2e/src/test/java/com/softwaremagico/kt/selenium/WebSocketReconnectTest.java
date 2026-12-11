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

import com.softwaremagico.kt.selenium.pages.FightPage;
import com.softwaremagico.kt.selenium.pages.LoginPage;
import com.softwaremagico.kt.selenium.pages.TournamentPage;
import com.softwaremagico.kt.selenium.pages.UserPage;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.devtools.Command;
import org.openqa.selenium.devtools.DevTools;
import org.testng.Assert;
import org.testng.annotations.Test;

import java.util.Map;

public class WebSocketReconnectTest extends AdvancedBrowserTest {
    private static final By CONNECTION_STATUS = By.cssSelector("app-websocket-status .connection-status");

    @Test
    public void reconnectRestoresCurrentStateAndContinuesReceivingLiveScores() {
        seed("League",2,1); fights.generateLeagueFights();
        final String editor="reconnect."+System.currentTimeMillis()+"@test.local";
        final UserPage users=new UserPage(client); users.open(URL);users.create(editor,PASSWORD);users.setEditorRole(editor);
        tournaments.open(URL);tournaments.select(tournament);tournaments.openFights();
        other=browser();
        final DevTools devTools=((ChromeDriver)other).getDevTools();
        devTools.createSession();
        devTools.send(new Command<>("Page.enable", Map.of()));
        // Selenium navigations reload the page, so the socket monitor must be reinstalled by the
        // browser itself on every new document instead of only once from the test script.
        devTools.send(new Command<>("Page.addScriptToEvaluateOnNewDocument", Map.of("source", """
            window.e2eSockets=[];
            const NativeSocket=window.WebSocket;
            window.WebSocket=class extends NativeSocket {
              constructor(...args) {
                // While blocked, hand STOMP a closed endpoint so its reconnect loop keeps
                // retrying without reaching the backend, emulating a network outage.
                super(window.e2eBlockSockets ? 'ws://127.0.0.1:9' : args[0], ...args.slice(1));
                window.e2eSockets.push(this);
              }
            };
            """)));
        final LoginPage login=new LoginPage(new WebDriverClient(other)); login.open(URL);
        login.login(editor,PASSWORD);
        final WebDriverClient remote=new WebDriverClient(other);
        final TournamentPage remoteTournaments=new TournamentPage(remote);
        remoteTournaments.open(URL);remoteTournaments.select(tournament);remoteTournaments.openFights();
        fights.scoreFirstDuelFor("Team 1");new FightPage(remote).waitUntilContainsScore("M");

        // Drop the live socket and block new connections: the remote screen now misses events.
        ((JavascriptExecutor)other).executeScript(
                "window.e2eBlockSockets=true;window.e2eOldSocketCount=window.e2eSockets.length;window.e2eSockets.forEach(s=>s.close());");
        remote.getWebDriverWait().until(browser -> !browser.findElements(CONNECTION_STATUS).isEmpty());

        score(duel(0),0,1,"Kote");
        Assert.assertFalse(new FightPage(remote).containsScore("K"));

        // Restoring the network reconnects and resynchronises the state that changed offline.
        ((JavascriptExecutor)other).executeScript("window.e2eBlockSockets=false;");
        remote.getWebDriverWait().until(browser -> Boolean.TRUE.equals(((JavascriptExecutor)browser).executeScript(
                "return window.e2eSockets.length>window.e2eOldSocketCount && window.e2eSockets.at(-1).readyState===1;")));
        new FightPage(remote).waitUntilContainsScore("K");
        remote.getWebDriverWait().until(browser -> browser.findElements(CONNECTION_STATUS).isEmpty());

        // Live propagation must keep working after the resynchronisation.
        score(duel(0),0,1,"Do");
        remote.getWebDriverWait().until(browser -> new FightPage(remote).containsScore("D"));
        Assert.assertEquals(number(request(other,"POST","/auth/jwt/renew",null),"status"),200);
    }
}
