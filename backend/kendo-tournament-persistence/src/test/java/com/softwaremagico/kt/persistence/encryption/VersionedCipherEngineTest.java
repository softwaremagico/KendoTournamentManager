package com.softwaremagico.kt.persistence.encryption;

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

import org.mockito.MockedStatic;
import org.testng.Assert;
import org.testng.annotations.Test;

import java.util.Base64;

import static org.mockito.Mockito.mockStatic;

@Test(groups = "cryptoConverters")
public class VersionedCipherEngineTest {
    private static final String PASSWORD = "test-database-key";
    private static final String MESSAGE = "Sensitive value";

    @Test
    public void writesAuthenticatedValuesAndReadsLegacyValues() {
        final VersionedCipherEngine engine = new VersionedCipherEngine();
        final String encrypted = engine.encrypt(MESSAGE, PASSWORD);
        Assert.assertTrue(encrypted.startsWith("v2:"));
        Assert.assertEquals(engine.decrypt(encrypted, PASSWORD), MESSAGE);
        final String legacy = new CBCCipherEngine().encrypt(MESSAGE, PASSWORD);
        Assert.assertEquals(engine.decrypt(legacy, PASSWORD), MESSAGE);
    }

    @Test
    public void usesTheConfiguredKeyWhenNoPasswordIsGiven() {
        try (MockedStatic<KeyProperty> keyProperty = mockStatic(KeyProperty.class)) {
            keyProperty.when(KeyProperty::getDatabaseEncryptionKey).thenReturn(PASSWORD);
            final VersionedCipherEngine engine = new VersionedCipherEngine();
            final String encrypted = engine.encrypt(MESSAGE);
            Assert.assertTrue(encrypted.startsWith("v2:"));
            Assert.assertEquals(engine.decrypt(encrypted), MESSAGE);
            final String legacy = new CBCCipherEngine().encrypt(MESSAGE, PASSWORD);
            Assert.assertEquals(engine.decrypt(legacy), MESSAGE);
        }
    }

    @Test
    public void handlesNullValues() {
        final VersionedCipherEngine engine = new VersionedCipherEngine();
        Assert.assertNull(engine.encrypt(null, PASSWORD));
        Assert.assertNull(engine.decrypt(null, PASSWORD));
        try (MockedStatic<KeyProperty> keyProperty = mockStatic(KeyProperty.class)) {
            keyProperty.when(KeyProperty::getDatabaseEncryptionKey).thenReturn(PASSWORD);
            Assert.assertNull(engine.encrypt(null));
            Assert.assertNull(engine.decrypt(null));
        }
    }

    @Test
    public void authenticatedCiphertextFitsTheDefaultTextColumnBudget() {
        final VersionedCipherEngine engine = new VersionedCipherEngine();
        final String value = "a".repeat(159);
        final String encrypted = engine.encrypt(value, PASSWORD);
        Assert.assertTrue(encrypted.length() <= 255,
                "Authenticated values must fit the existing 255-character text columns.");
        Assert.assertEquals(engine.decrypt(encrypted, PASSWORD), value);
        Assert.assertTrue(new CBCCipherEngine().encrypt(value, PASSWORD).length() <= 255,
                "The legacy format must fit the same column budget.");
    }

    @Test
    public void rejectsModifiedCiphertext() {
        final VersionedCipherEngine engine = new VersionedCipherEngine();
        final byte[] bytes = Base64.getDecoder().decode(engine.encrypt(MESSAGE, PASSWORD).substring(3));
        bytes[bytes.length - 1] ^= 1;
        final String modified = "v2:" + Base64.getEncoder().encodeToString(bytes);
        Assert.expectThrows(InvalidEncryptionException.class, () -> engine.decrypt(modified, PASSWORD));
    }
}
