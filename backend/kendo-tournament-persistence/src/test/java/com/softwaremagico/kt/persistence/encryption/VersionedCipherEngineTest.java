package com.softwaremagico.kt.persistence.encryption;

import org.testng.Assert;
import org.testng.annotations.Test;

import java.util.Base64;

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
    public void authenticatedCiphertextFitsTheDefaultTextColumnBudget() {
        final VersionedCipherEngine engine = new VersionedCipherEngine();
        final String value = "a".repeat(128);
        final String encrypted = engine.encrypt(value, PASSWORD);
        Assert.assertTrue(encrypted.length() <= 255,
                "Authenticated values must fit the existing 255-character text columns.");
        Assert.assertEquals(engine.decrypt(encrypted, PASSWORD), value);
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
