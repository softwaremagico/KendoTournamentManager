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
import com.softwaremagico.kt.selenium.pages.LoginPage;
import com.softwaremagico.kt.selenium.pages.ParticipantPage;
import com.softwaremagico.kt.selenium.pages.TournamentPage;
import com.sun.net.httpserver.HttpServer;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.chrome.ChromeOptions;
import org.openqa.selenium.logging.LogType;
import org.openqa.selenium.logging.LoggingPreferences;
import org.testng.Assert;
import org.testng.annotations.AfterClass;
import org.testng.annotations.BeforeClass;
import org.testng.annotations.Test;

import java.net.URI;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.logging.Level;

/**
 * End-to-end coverage for the security hardening introduced after the audit:
 * exact CORS origins, WebSocket origin checks and signed guest capabilities.
 */
public class SecurityHardeningE2ETest {
    private static final String BASE_URL = System.getProperty("selenium.base-url", "http://localhost:14200");
    private static final String USERNAME = System.getProperty("selenium.username", "e2e-admin@test.local");
    private static final String PASSWORD = System.getProperty("selenium.password", "E2e-password-123");

    private WebDriver administratorDriver;
    private final List<WebDriver> temporaryDrivers = new ArrayList<>();

    @BeforeClass
    public void setUp() {
        administratorDriver = createDriver();
        final LoginPage loginPage = new LoginPage(new WebDriverClient(administratorDriver));
        loginPage.open(BASE_URL);
        loginPage.login(USERNAME, PASSWORD);
        new WebDriverClient(administratorDriver).findVisible(By.id("navbar"));
    }

    @AfterClass(alwaysRun = true)
    public void tearDown() {
        quit(administratorDriver);
        temporaryDrivers.forEach(this::quit);
        temporaryDrivers.clear();
    }

    @Test
    public void contentSecurityPolicyBlocksInlineScripts() {
        final Boolean blocked = (Boolean) ((JavascriptExecutor) administratorDriver).executeScript(
                "window.__cspProbe = false;"
                        + "const script = document.createElement('script');"
                        + "script.textContent = 'window.__cspProbe = true';"
                        + "document.body.appendChild(script);"
                        + "script.remove(); return !window.__cspProbe;");
        Assert.assertTrue(blocked, "Inline injected scripts must be blocked by the frontend CSP.");
    }

    @Test
    public void contentSecurityPolicyBlocksUntrustedStyles() {
        final Boolean blocked = (Boolean) ((JavascriptExecutor) administratorDriver).executeScript(
                "const style = document.createElement('style');"
                        + "style.textContent = 'body { color: rgb(1, 2, 3) }';"
                        + "document.head.appendChild(style);"
                        + "const blocked = style.sheet === null; style.remove(); return blocked;");
        Assert.assertTrue(blocked, "A style without the response nonce must be blocked.");
    }

    @Test
    public void contentSecurityPolicyAllowsInlineStyleAttributes() {
        final Boolean applied = (Boolean) ((JavascriptExecutor) administratorDriver).executeScript(
                "const element = document.createElement('div');"
                        + "element.setAttribute('style', 'display: none');"
                        + "document.body.appendChild(element);"
                        + "const display = window.getComputedStyle(element).display;"
                        + "element.remove(); return display === 'none';");
        Assert.assertTrue(applied, "Inline style attributes used by icons and charts must be applied.");
    }

    @Test
    public void reportOnlyFramePolicyIsPresentOnEntryDocuments() throws Exception {
        final HttpClient client = HttpClient.newHttpClient();
        for (String path : List.of("/", "/index.html")) {
            final HttpRequest request = HttpRequest.newBuilder(URI.create(BASE_URL + path)).GET().build();
            final HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            Assert.assertEquals(response.statusCode(), 200);
            Assert.assertEquals(response.headers().firstValue("Content-Security-Policy-Report-Only").orElse(""),
                    "frame-ancestors 'self'");
            Assert.assertTrue(response.body().contains("http-equiv=\"Content-Security-Policy\""),
                    "The existing enforced meta policy must remain in place.");
            Assert.assertTrue(response.headers().firstValue("Cache-Control").orElse("").contains("no-store"));
        }
    }

    @Test
    public void reportOnlyFramePolicyDoesNotBlockCrossOriginEmbedding() throws Exception {
        final HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            final byte[] body = ("<!doctype html><iframe id=\"embedded\" src=\"" + BASE_URL + "/\"></iframe>")
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "text/html; charset=utf-8");
            exchange.sendResponseHeaders(200, body.length);
            try (var output = exchange.getResponseBody()) {
                output.write(body);
            }
        });
        server.start();
        final ChromeOptions options = new ChromeOptions();
        options.addArguments("--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu");
        if (Boolean.parseBoolean(System.getProperty("selenium.headless", "true"))) {
            options.addArguments("--headless=new");
        }
        final String chromeBinary = System.getProperty("selenium.chrome.binary");
        if (chromeBinary != null && !chromeBinary.isBlank()) {
            options.setBinary(chromeBinary);
        }
        final LoggingPreferences logging = new LoggingPreferences();
        logging.enable(LogType.BROWSER, Level.ALL);
        options.setCapability("goog:loggingPrefs", logging);
        final WebDriver driver = new ChromeDriver(options);
        try {
            driver.get("http://127.0.0.1:" + server.getAddress().getPort() + "/");
            final WebDriverClient browser = new WebDriverClient(driver);
            driver.switchTo().frame(browser.findVisible(By.id("embedded")));
            browser.findVisible(By.id("login"));
            final String logs = driver.manage().logs().get(LogType.BROWSER).getAll().toString();
            Assert.assertTrue(logs.contains("frame-ancestors") && logs.contains("violates"),
                    "The browser should report the candidate framing violation locally: " + logs);
        } finally {
            quit(driver);
            server.stop(0);
        }
    }

    @Test
    public void reportOnlyFramePolicyCanSendReportsToAnOptInCollector() throws Exception {
        final HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        final CountDownLatch received = new CountDownLatch(1);
        final AtomicReference<String> report = new AtomicReference<>();
        server.createContext("/report", exchange -> {
            if ("POST".equals(exchange.getRequestMethod())) {
                report.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                received.countDown();
            }
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
        });
        server.createContext("/child", exchange -> {
            final byte[] body = "<!doctype html><p id=\"loaded\">Loaded</p>".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "text/html; charset=utf-8");
            exchange.getResponseHeaders().set("Content-Security-Policy-Report-Only",
                    "frame-ancestors 'self'; report-uri /report");
            exchange.sendResponseHeaders(200, body.length);
            try (var output = exchange.getResponseBody()) {
                output.write(body);
            }
        });
        server.createContext("/", exchange -> {
            final String child = "http://localhost:" + server.getAddress().getPort() + "/child";
            final byte[] body = ("<!doctype html><iframe id=\"embedded\" src=\"" + child + "\"></iframe>")
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "text/html; charset=utf-8");
            exchange.sendResponseHeaders(200, body.length);
            try (var output = exchange.getResponseBody()) {
                output.write(body);
            }
        });
        server.start();
        final WebDriver driver = createDriver();
        try {
            driver.get("http://127.0.0.1:" + server.getAddress().getPort() + "/");
            final WebDriverClient browser = new WebDriverClient(driver);
            driver.switchTo().frame(browser.findVisible(By.id("embedded")));
            browser.findVisible(By.id("loaded"));
            Assert.assertTrue(received.await(10, TimeUnit.SECONDS), "A CSP report should reach the opt-in collector.");
            Assert.assertTrue(report.get().contains("frame-ancestors"), "The report must identify the violated directive.");
        } finally {
            quit(driver);
            server.stop(0);
        }
    }

    @Test
    public void contentSecurityPolicyUsesFreshNonces() throws Exception {
        final HttpClient client = HttpClient.newHttpClient();
        final HttpRequest request = HttpRequest.newBuilder(URI.create(BASE_URL + "/index.html")).GET().build();
        final HttpResponse<String> first = client.send(request, HttpResponse.BodyHandlers.ofString());
        final HttpResponse<String> second = client.send(request, HttpResponse.BodyHandlers.ofString());
        Assert.assertEquals(first.statusCode(), 200);
        Assert.assertEquals(second.statusCode(), 200);
        Assert.assertTrue(first.headers().firstValue("Cache-Control").orElse("").contains("no-store"));
        final Pattern pattern = Pattern.compile("ngcspnonce=\"([a-f0-9]{32})\"", Pattern.CASE_INSENSITIVE);
        final Matcher firstNonce = pattern.matcher(first.body());
        final Matcher secondNonce = pattern.matcher(second.body());
        Assert.assertTrue(firstNonce.find(), "The server must replace the nonce placeholder.");
        Assert.assertTrue(secondNonce.find(), "The server must replace the nonce placeholder on every request.");
        Assert.assertNotEquals(firstNonce.group(1), secondNonce.group(1), "Each response must use a fresh nonce.");
        Assert.assertTrue(first.body().contains("'nonce-" + firstNonce.group(1) + "'"),
                "The policy and Angular must receive the same nonce.");
        Assert.assertFalse(first.body().contains("__CSP_NONCE__"));
    }

    @Test
    public void browserSessionUsesHttpOnlyCookieAndNoStoredJwt() {
        final org.openqa.selenium.Cookie session = administratorDriver.manage().getCookieNamed("__Host-kendo-session");
        Assert.assertNotNull(session, "Login must establish the host-only session cookie.");
        Assert.assertTrue(session.isHttpOnly(), "The session cookie must not be readable by JavaScript.");
        Assert.assertTrue(session.isSecure(), "The session cookie must be Secure.");
        Assert.assertEquals(session.getPath(), "/", "The session cookie must be scoped to the whole site.");

        final JavascriptExecutor script = (JavascriptExecutor) administratorDriver;
        Assert.assertNull(script.executeScript("return localStorage.getItem('.jwt');"),
                "The access token must never be stored in localStorage.");
        Assert.assertNull(script.executeScript("return sessionStorage.getItem('.jwt');"),
                "The access token must never be stored in sessionStorage.");
        final String visibleCookies = (String) script.executeScript("return document.cookie;");
        Assert.assertFalse(visibleCookies.contains("__Host-kendo-session"),
                "The HttpOnly session cookie must not appear in document.cookie: " + visibleCookies);
        Assert.assertTrue(visibleCookies.contains("XSRF-TOKEN"),
                "The JavaScript-readable CSRF cookie must be available to the frontend.");
    }

    @Test
    public void cookieMutationWithoutCsrfTokenIsRejected() {
        final Object status = ((JavascriptExecutor) administratorDriver).executeAsyncScript(
                "const done = arguments[arguments.length - 1];" +
                        "fetch(window.__config.backendUrl + '/auth/jwt/renew', {method: 'POST', credentials: 'include'})" +
                        "  .then(response => done(response.status))" +
                        "  .catch(error => done('error:' + error));");
        Assert.assertEquals(String.valueOf(status), "403",
                "A cookie-authenticated mutation without the double-submit token must be rejected.");
    }

    @Test
    public void bearerClientKeepsWorkingWithoutCsrfToken() {
        final Object result = ((JavascriptExecutor) administratorDriver).executeAsyncScript(
                "const [username, password, done] = arguments;" +
                        "fetch(window.__config.backendUrl + '/auth/public/login', {" +
                        "  method: 'POST', credentials: 'omit', headers: {'Content-Type': 'application/json'}," +
                        "  body: JSON.stringify({username, password})" +
                        "}).then(async response => {" +
                        "  const token = response.headers.get('Authorization');" +
                        "  if (!token) { done('no-token:' + response.status); return; }" +
                        "  const renew = await fetch(window.__config.backendUrl + '/auth/jwt/renew', {" +
                        "    method: 'POST', credentials: 'omit', headers: {Authorization: 'Bearer ' + token}" +
                        "  });" +
                        "  done('renew:' + renew.status);" +
                        "}).catch(error => done('error:' + error));", USERNAME, PASSWORD);
        Assert.assertEquals(result, "renew:200",
                "Bearer clients must keep renewing without a CSRF token.");
    }

    @Test
    public void onlyConfiguredOriginCanCallBackendFromBrowser() {
        final String allowedResult = probeCrossOriginFetch(BASE_URL);
        Assert.assertTrue(allowedResult.startsWith("status:200"),
                "The configured frontend origin must be allowed by CORS, got: " + allowedResult);

        final String unconfiguredUrl = BASE_URL.replace("localhost", "127.0.0.1");
        Assert.assertNotEquals(unconfiguredUrl, BASE_URL, "The test needs a second origin with a different host.");
        final String blockedResult = probeCrossOriginFetch(unconfiguredUrl);
        Assert.assertTrue(blockedResult.startsWith("error:"),
                "An origin absent from SERVER_CORS_DOMAINS must be rejected, got: " + blockedResult);
    }

    @Test
    public void websocketHandshakeRejectsUnconfiguredOrigin() {
        final String allowedResult = probeWebSocket(BASE_URL);
        Assert.assertEquals(allowedResult, "open",
                "The configured frontend origin must complete the WebSocket handshake, got: " + allowedResult);

        final String unconfiguredUrl = BASE_URL.replace("localhost", "127.0.0.1");
        final String blockedResult = probeWebSocket(unconfiguredUrl);
        Assert.assertTrue(blockedResult.equals("error") || blockedResult.startsWith("close:"),
                "A WebSocket handshake from an unknown origin must fail, got: " + blockedResult);
    }

    @Test
    public void tamperedGuestTicketCannotOpenTournament() {
        final String identifier = Long.toString(System.currentTimeMillis());
        final String clubName = "Security Club " + identifier;
        final String firstParticipant = "SecurityFirst" + identifier;
        final String secondParticipant = "SecuritySecond" + identifier;
        final String tournamentName = "Security Tournament " + identifier;
        final WebDriverClient administratorClient = new WebDriverClient(administratorDriver);

        final ClubPage clubPage = new ClubPage(administratorClient);
        clubPage.open(BASE_URL);
        clubPage.create(clubName, "Spain", "Valéncia");

        final ParticipantPage participantPage = new ParticipantPage(administratorClient);
        participantPage.open(BASE_URL);
        participantPage.create(firstParticipant, "Player", "SFA" + identifier, clubName);
        participantPage.create(secondParticipant, "Player", "SFB" + identifier, clubName);

        final TournamentPage tournamentPage = new TournamentPage(administratorClient);
        tournamentPage.open(BASE_URL);
        tournamentPage.createLeague(tournamentName, 1);
        tournamentPage.addCompetitors(firstParticipant, secondParticipant);
        tournamentPage.createTeams(2, 2);
        final String guestLink = tournamentPage.openGuestQrLink(tournamentName);
        Assert.assertTrue(guestLink.contains("ticket="), "The QR link must carry a signed guest ticket.");
        tournamentPage.openFights();
        new FightPage(administratorClient).generateLeagueFights();

        final WebDriver guestDriver = createDriver();
        temporaryDrivers.add(guestDriver);
        guestDriver.get(guestLink);
        new WebDriverClient(guestDriver).findVisible(By.cssSelector("fight"));

        final String tamperedLink = guestLink.replaceFirst("([?&]ticket=)([^&]+)", "$1tampered-$2");
        Assert.assertNotEquals(tamperedLink, guestLink, "The ticket must be modifiable for this test.");
        final WebDriver attackerDriver = createDriver();
        temporaryDrivers.add(attackerDriver);
        attackerDriver.get(tamperedLink);
        final WebDriverClient attackerClient = new WebDriverClient(attackerDriver);
        attackerClient.findVisible(By.id("login"));
        Assert.assertTrue(attackerClient.findAll(By.cssSelector("fight")).isEmpty(),
                "A tampered ticket must not open a guest session.");
    }

    private String probeCrossOriginFetch(String pageUrl) {
        final WebDriver driver = createDriver();
        temporaryDrivers.add(driver);
        driver.get(pageUrl);
        new WebDriverClient(driver).findVisible(By.id("login"));
        return (String) ((JavascriptExecutor) driver).executeAsyncScript(
                "const done = arguments[arguments.length - 1];" +
                        "try {" +
                        "  fetch(window.__config.backendUrl + '/info/health-check', {credentials: 'include'})" +
                        "    .then(response => done('status:' + response.status))" +
                        "    .catch(error => done('error:' + error));" +
                        "} catch (error) {" +
                        "  done('error:' + error);" +
                        "}");
    }

    private String probeWebSocket(String pageUrl) {
        final WebDriver driver = createDriver();
        temporaryDrivers.add(driver);
        driver.get(pageUrl);
        new WebDriverClient(driver).findVisible(By.id("login"));
        return (String) ((JavascriptExecutor) driver).executeAsyncScript(
                "const done = arguments[arguments.length - 1];" +
                        "let finished = false;" +
                        "let timer;" +
                        "const finish = result => {" +
                        "  if (!finished) { finished = true; clearTimeout(timer); done(result); }" +
                        "};" +
                        "try {" +
                        "  const socket = new WebSocket(window.__config.websocketsUrl);" +
                        "  timer = setTimeout(() => { try { socket.close(); } catch (ignored) {} finish('timeout'); }, 5000);" +
                        "  socket.onopen = () => { finish('open'); try { socket.close(); } catch (ignored) {} };" +
                        "  socket.onerror = () => finish('error');" +
                        "  socket.onclose = event => finish('close:' + event.code);" +
                        "} catch (error) {" +
                        "  finish('error:' + error);" +
                        "}");
    }

    private WebDriver createDriver() {
        return ChromeDriverFactory.create(Boolean.parseBoolean(System.getProperty("selenium.headless", "true")));
    }

    private void quit(WebDriver driver) {
        if (driver != null) {
            driver.quit();
        }
    }
}
