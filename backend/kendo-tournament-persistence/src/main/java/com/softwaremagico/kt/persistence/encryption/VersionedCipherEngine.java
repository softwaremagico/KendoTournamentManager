package com.softwaremagico.kt.persistence.encryption;

/**
 * Writes authenticated versioned values while retaining read compatibility with
 * the original unversioned CBC format.
 */
public class VersionedCipherEngine implements ICipherEngine {
    private static final String VERSION = "v2:";
    private final ICipherEngine authenticated = new GCMCipherEngine();
    private final ICipherEngine legacy = new CBCCipherEngine();

    @Override
    public String encrypt(String input) {
        return input == null ? null : VERSION + authenticated.encrypt(input);
    }

    @Override
    public String encrypt(String input, String password) {
        return input == null ? null : VERSION + authenticated.encrypt(input, password);
    }

    @Override
    public String decrypt(String encrypted) {
        if (encrypted == null) {
            return null;
        }
        return encrypted.startsWith(VERSION) ? authenticated.decrypt(encrypted.substring(VERSION.length()))
                : legacy.decrypt(encrypted);
    }

    @Override
    public String decrypt(String encrypted, String password) {
        if (encrypted == null) {
            return null;
        }
        return encrypted.startsWith(VERSION) ? authenticated.decrypt(encrypted.substring(VERSION.length()), password)
                : legacy.decrypt(encrypted, password);
    }
}
