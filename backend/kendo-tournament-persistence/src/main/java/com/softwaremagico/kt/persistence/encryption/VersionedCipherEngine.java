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
