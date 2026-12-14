package com.softwaremagico.kt.rest.services;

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

import com.softwaremagico.kt.core.controller.VersionController;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.io.File;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.LongSupplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;


@RestController
@RequestMapping("/info")
public class Info {

    private static final int CHECKING_VERSION_TIME_MINUTES = 30;
    private static final long HEALTH_CACHE_NANOS = TimeUnit.SECONDS.toNanos(20);
    private static final int PERCENT = 100;
    private static final int QUERY_TIMEOUT_SECONDS = 5;
    private static final Logger LOGGER = LoggerFactory.getLogger(Info.class);

    private final VersionController versionController;
    private final DataSource dataSource;
    private final String diskPath;
    private final int diskUsageThreshold;
    private final LongSupplier nanoTime;
    private final AtomicReference<HealthSnapshot> cachedHealth = new AtomicReference<>();

    private record HealthSnapshot(ResponseEntity<String> response, long checkedAt) { }
    private String latestVersion;
    private LocalDateTime checkedVersionAt;

    @Value("${enable.tenancy:true}")
    private boolean tenancyEnabled = true;

    @Autowired
    public Info(VersionController versionController, DataSource dataSource,
                @Value("${health.disk.path:.}") String diskPath,
                @Value("${health.disk.usage.threshold:90}") int diskUsageThreshold) {
        this(versionController, dataSource, diskPath, diskUsageThreshold, System::nanoTime);
    }

    Info(VersionController versionController, DataSource dataSource, String diskPath, int diskUsageThreshold,
         LongSupplier nanoTime) {
        this.versionController = versionController;
        this.dataSource = dataSource;
        this.diskPath = diskPath;
        if (diskUsageThreshold < 1 || diskUsageThreshold > PERCENT) {
            throw new IllegalArgumentException("health.disk.usage.threshold must be between 1 and 100");
        }
        this.diskUsageThreshold = diskUsageThreshold;
        this.nanoTime = nanoTime;
    }

    @Operation(summary = "Check database connectivity and available disk space.")
    @GetMapping(value = "/health-check")
    public ResponseEntity<String> healthCheck() {
        final HealthSnapshot cached = cachedHealth.get();
        if (cached != null && nanoTime.getAsLong() - cached.checkedAt() < HEALTH_CACHE_NANOS) {
            return cached.response();
        }
        return refreshHealth();
    }

    private synchronized ResponseEntity<String> refreshHealth() {
        final HealthSnapshot cached = cachedHealth.get();
        if (cached != null && nanoTime.getAsLong() - cached.checkedAt() < HEALTH_CACHE_NANOS) {
            return cached.response();
        }
        final ResponseEntity<String> result = checkHealth();
        cachedHealth.set(new HealthSnapshot(result, nanoTime.getAsLong()));
        return result;
    }

    private ResponseEntity<String> checkHealth() {
        boolean healthy = true;
        try (Connection connection = dataSource.getConnection();
             Statement statement = connection.createStatement()) {
            statement.setQueryTimeout(QUERY_TIMEOUT_SECONDS);
            statement.execute("SELECT 1");
        } catch (SQLException | RuntimeException exception) {
            LOGGER.error("Database health check failed", exception);
            healthy = false;
        }
        final File disk = new File(diskPath);
        final long total = disk.getTotalSpace();
        final long usable = disk.getUsableSpace();
        if (!disk.exists() || total <= 0 || usable < 0
                || (double) (total - usable) / total * PERCENT >= diskUsageThreshold) {
            LOGGER.error("Disk health check failed for {}: total={} usable={} threshold={}%",
                    diskPath, total, usable, diskUsageThreshold);
            healthy = false;
        }
        return healthy ? ResponseEntity.ok("") : ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body("Health check failed");
    }

    @Operation(summary = "Basic configuration values needed by the front-end.")
    @GetMapping(value = "/app-config", produces = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Boolean> getAppConfig() {
        return Map.of("tenancyEnabled", tenancyEnabled);
    }


    @Operation(summary = "Basic method that checks the latest deployed version of the software.")
    @GetMapping(value = "/latest-version", produces = MediaType.TEXT_PLAIN_VALUE)
    public ResponseEntity<String> getLatestVersion(HttpServletRequest request) {
        //To no request too much to github.
        if (checkedVersionAt != null && checkedVersionAt.isBefore(LocalDateTime.now(ZoneId.systemDefault())
                .plusMinutes(CHECKING_VERSION_TIME_MINUTES))) {
            return ResponseEntity.ok().body(latestVersion);
        }
        try {
            latestVersion = versionController.getLatestVersionFromGithub();
            checkedVersionAt = LocalDateTime.now(ZoneId.systemDefault());
            return ResponseEntity.ok().body(latestVersion);
        } catch (Exception _) {
            return ResponseEntity.status(HttpStatus.NO_CONTENT).body("");
        }
    }
}
