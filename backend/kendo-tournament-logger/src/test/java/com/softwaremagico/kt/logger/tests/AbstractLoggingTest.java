package com.softwaremagico.kt.logger.tests;

/*-
 * #%L
 * Kendo Tournament Manager (Logger)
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

import com.softwaremagico.kt.logger.AbstractLogging;
import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.aspectj.lang.JoinPoint;
import org.aspectj.lang.Signature;
import org.mockito.Mock;
import org.mockito.MockitoAnnotations;
import org.slf4j.LoggerFactory;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

import static org.mockito.Mockito.when;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertTrue;

public class AbstractLoggingTest {

    private ExposedLogging logging;

    @Mock
    private JoinPoint joinPoint;

    @Mock
    private Signature signature;

    @BeforeMethod(alwaysRun = true)
    public void setUp() {
        MockitoAnnotations.openMocks(this);
        logging = new ExposedLogging();
        ((ch.qos.logback.classic.Logger) LoggerFactory.getLogger(ExposedLogging.class)).setLevel(Level.DEBUG);
    }

    @Test(groups = "abstractLoggingTests")
    public void shouldBuildLogMessageWithParameters() {
        when(joinPoint.getSignature()).thenReturn(signature);
        when(signature.getName()).thenReturn("method");
        when(joinPoint.getTarget()).thenReturn(new LocalTarget());

        String message = logging.callLogMessage(joinPoint, "one", 2);

        assertTrue(message.contains("Entering in"));
        assertTrue(message.contains("LocalTarget.method(one, 2)"));
        assertTrue(message.contains(" at "));
        assertFalse(message.contains("["));
    }

    @Test(groups = "abstractLoggingTests")
    public void shouldNormalizeInnerClassName() {
        when(joinPoint.getTarget()).thenReturn(new Outer.Inner());

        String className = logging.callGetTargetClassName(joinPoint);

        assertTrue(className.contains("Outer.Inner"));
        assertFalse(className.contains("$"));
    }

    @Test(groups = "abstractLoggingTests")
    public void shouldAcceptTimedLogWithoutExceptions() {
        when(joinPoint.getSignature()).thenReturn(signature);
        when(signature.getName()).thenReturn("method");
        when(joinPoint.getTarget()).thenReturn(new LocalTarget());
        when(joinPoint.getArgs()).thenReturn(new Object[]{"txt", null, 3});

        logging.callTimedLog(25L, joinPoint);
    }

    @Test(groups = "abstractLoggingTests")
    public void shouldLogJoinPointWhenDebugEnabled() {
        when(joinPoint.getSignature()).thenReturn(signature);
        when(signature.getName()).thenReturn("method");
        when(joinPoint.getTarget()).thenReturn(new LocalTarget());

        logging.callLog(joinPoint, "one", 2);
    }

    @Test(groups = "abstractLoggingTests")
    public void shouldLogTemplateMessage() {
        logging.callLogTemplate("Value: {}", "sample");
    }

    @Test(groups = "abstractLoggingTests")
    public void shouldSanitizeNullTemplateAndArguments() {
        logging.callLogTemplate(null, (Object[]) null);
        logging.callLogTemplate(null, "value", null);
    }

    @Test(groups = "abstractLoggingTests")
    public void shouldReplaceControlCharactersInTemplateAndArguments() {
        final ch.qos.logback.classic.Logger logger =
                (ch.qos.logback.classic.Logger) LoggerFactory.getLogger(ExposedLogging.class);
        final ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            logging.callLogTemplate("line:\n{}", "a\tb");
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }

        assertEquals(appender.list.size(), 1);
        assertEquals(appender.list.get(0).getFormattedMessage(), "line:_a_b");
    }

    @Test(groups = "abstractLoggingTests")
    public void shouldRedactJwtAndNamedSecrets() {
        final String jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

        final String redacted = logging.callSanitize("Bearer " + jwt + ", invitation=jwt.invitation");

        assertFalse(redacted.contains("eyJ"));
        assertFalse(redacted.contains("jwt.invitation"));
        assertTrue(redacted.contains("[REDACTED]"));
    }

    @Test(groups = "abstractLoggingTests")
    public void shouldRedactInvitationHeaderFromDebugLogs() {
        final ch.qos.logback.classic.Logger logger =
                (ch.qos.logback.classic.Logger) LoggerFactory.getLogger(ExposedLogging.class);
        final ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            logging.callLogTemplate("headers {}", "X-Registration-Invitation=eyJhbGciOiJIUzI1NiJ9.header.signature");
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }

        assertEquals(appender.list.size(), 1);
        assertFalse(appender.list.get(0).getFormattedMessage().contains("eyJ"));
        assertTrue(appender.list.get(0).getFormattedMessage().contains("[REDACTED]"));
    }

    private static final class ExposedLogging extends AbstractLogging {
        public String callLogMessage(JoinPoint joinPoint, Object... args) {
            return logMessage(joinPoint, args);
        }

        public String callGetTargetClassName(JoinPoint joinPoint) {
            return getTargetClassName(joinPoint);
        }

        public void callTimedLog(long millis, JoinPoint joinPoint, Object... args) {
            log(millis, joinPoint, args);
        }

        public void callLog(JoinPoint joinPoint, Object... args) {
            log(joinPoint, args);
        }

        public void callLogTemplate(String messageTemplate, Object... arguments) {
            log(messageTemplate, arguments);
        }

        public String callSanitize(String value) {
            return sanitize(value);
        }
    }

    private static final class LocalTarget {
    }

    private static final class Outer {
        private static final class Inner {
        }
    }
}




