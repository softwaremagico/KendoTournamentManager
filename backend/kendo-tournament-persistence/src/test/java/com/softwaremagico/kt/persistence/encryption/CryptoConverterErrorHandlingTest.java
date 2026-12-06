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
import org.testng.annotations.Test;

import static org.mockito.Mockito.mockStatic;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;

/**
 * Invalid stored values must be reported without writing the decoded value to
 * the application log.
 */
@Test(groups = "cryptoConverters")
public class CryptoConverterErrorHandlingTest {
    private static final String INVALID_VALUE = "not-a-valid-value";

    @Test
    public void byteArrayInvalidValueReturnsEmptyArray() {
        withPlaintextInput(() -> {
            final byte[] value = new ByteArrayCryptoConverter().convertToEntityAttribute(INVALID_VALUE);
            assertNotNull(value);
            assertEquals(value.length, 0);
        });
    }

    @Test
    public void doubleInvalidValueReturnsNull() {
        withPlaintextInput(() -> assertNull(new DoubleCryptoConverter().convertToEntityAttribute(INVALID_VALUE)));
    }

    @Test
    public void floatInvalidValueReturnsNull() {
        withPlaintextInput(() -> assertNull(new FloatCryptoConverter().convertToEntityAttribute(INVALID_VALUE)));
    }

    @Test
    public void integerInvalidValueReturnsNull() {
        withPlaintextInput(() -> assertNull(new IntegerCryptoConverter().convertToEntityAttribute(INVALID_VALUE)));
    }

    @Test
    public void longInvalidValueReturnsNull() {
        withPlaintextInput(() -> assertNull(new LongCryptoConverter().convertToEntityAttribute(INVALID_VALUE)));
    }

    @Test
    public void localDateInvalidValueReturnsNull() {
        withPlaintextInput(() -> assertNull(new LocalDateCryptoConverter().convertToEntityAttribute(INVALID_VALUE)));
    }

    @Test
    public void localDateTimeInvalidValueReturnsNull() {
        withPlaintextInput(() -> assertNull(new LocalDateTimeCryptoConverter().convertToEntityAttribute(INVALID_VALUE)));
    }

    @Test
    public void timestampInvalidValueReturnsNull() {
        withPlaintextInput(() -> assertNull(new TimestampCryptoConverter().convertToEntityAttribute(INVALID_VALUE)));
    }

    private void withPlaintextInput(Runnable assertions) {
        try (MockedStatic<KeyProperty> keyProperty = mockStatic(KeyProperty.class)) {
            keyProperty.when(KeyProperty::getDatabaseEncryptionKey).thenReturn(null);
            assertions.run();
        }
    }
}
