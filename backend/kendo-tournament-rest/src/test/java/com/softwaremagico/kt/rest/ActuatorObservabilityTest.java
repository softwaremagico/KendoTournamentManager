package com.softwaremagico.kt.rest;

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

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.health.actuate.endpoint.HealthEndpointGroup;
import org.springframework.boot.health.actuate.endpoint.HealthEndpointGroups;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.Status;
import org.springframework.boot.jdbc.health.DataSourceHealthIndicator;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.datasource.AbstractDataSource;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.testng.AbstractTestNGSpringContextTests;
import org.springframework.test.web.servlet.MockMvc;
import org.testng.annotations.Test;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertTrue;

/**
 * Verifies the public probes, the protected detailed health endpoint and the
 * Prometheus export. The production {@code application.properties} enables the
 * same groups; they are repeated here because the test resources define their
 * own base configuration.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT)
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "management.endpoints.web.exposure.include=health,metrics,prometheus",
        "management.endpoint.health.probes.enabled=true",
        "management.endpoint.health.show-details=always",
        "management.endpoint.health.group.liveness.include=livenessState",
        "management.endpoint.health.group.liveness.show-details=never",
        "management.endpoint.health.group.readiness.include=readinessState,db",
        "management.endpoint.health.group.readiness.show-details=never"
})
@Test(groups = "actuatorObservability")
public class ActuatorObservabilityTest extends AbstractTestNGSpringContextTests {

    private static final SimpleGrantedAuthority ADMIN = new SimpleGrantedAuthority("ADMIN");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private HealthEndpointGroups healthEndpointGroups;

    @Test
    public void probesUseTheExpectedContributors() {
        final HealthEndpointGroup liveness = healthEndpointGroups.get("liveness");
        final HealthEndpointGroup readiness = healthEndpointGroups.get("readiness");
        assertNotNull(liveness);
        assertNotNull(readiness);
        assertTrue(liveness.isMember("livenessState"));
        assertTrue(readiness.isMember("readinessState"));
        assertTrue(readiness.isMember("db"));
    }

    @Test
    public void databaseHealthIndicatorReportsDownWhenTheDatabaseIsUnreachable() {
        final DataSource failingDataSource = new AbstractDataSource() {
            @Override
            public Connection getConnection() throws SQLException {
                throw new SQLException("database unavailable");
            }

            @Override
            public Connection getConnection(String username, String password) throws SQLException {
                throw new SQLException("database unavailable");
            }
        };

        final Health health = new DataSourceHealthIndicator(failingDataSource).health();

        assertEquals(health.getStatus(), Status.DOWN);
    }

    @Test
    public void livenessProbeIsPublicAndOnlyShowsAggregatedStatus() throws Exception {
        mockMvc.perform(get("/actuator/health/liveness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.components").doesNotExist());
    }

    @Test
    public void readinessProbeChecksTheDatabaseAndOnlyShowsAggregatedStatus() throws Exception {
        mockMvc.perform(get("/actuator/health/readiness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.components").doesNotExist());
    }

    @Test
    public void detailedHealthRequiresAuthentication() throws Exception {
        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    public void detailedHealthShowsDatabaseStatusToAdministrators() throws Exception {
        mockMvc.perform(get("/actuator/health").with(user("admin").authorities(ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.components.db.status").value("UP"));
    }

    @Test
    public void prometheusMetricsRequireAnAdministrator() throws Exception {
        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/actuator/prometheus").with(user("admin").authorities(ADMIN)))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("kendo_websockets_sessions_active")))
                .andExpect(content().string(containsString("kendo_websockets_messages_sent_total")))
                .andExpect(content().string(containsString("jvm_memory_used_bytes")));
    }
}
