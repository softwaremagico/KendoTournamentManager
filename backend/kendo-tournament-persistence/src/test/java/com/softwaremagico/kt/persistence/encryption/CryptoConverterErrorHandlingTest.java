package com.softwaremagico.kt.persistence.encryption;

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
