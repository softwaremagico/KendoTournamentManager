package com.softwaremagico.kt.rest.exceptions;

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

import com.softwaremagico.kt.core.exceptions.InvalidChallengeDistanceException;
import com.softwaremagico.kt.core.exceptions.InvalidCsvFieldException;
import com.softwaremagico.kt.core.exceptions.InvalidCsvRowException;
import com.softwaremagico.kt.core.exceptions.InvalidFightException;
import com.softwaremagico.kt.core.exceptions.InvalidGroupException;
import com.softwaremagico.kt.core.exceptions.LevelNotFinishedException;
import com.softwaremagico.kt.core.exceptions.NoContentException;
import com.softwaremagico.kt.core.exceptions.NotFoundException;
import com.softwaremagico.kt.core.exceptions.RegistrationTeamFullException;
import com.softwaremagico.kt.core.exceptions.RegistrationTeamNameExistsException;
import com.softwaremagico.kt.core.exceptions.ValidateBadRequestException;
import com.softwaremagico.kt.core.exceptions.TokenExpiredException;
import com.softwaremagico.kt.logger.RestServerExceptionLogger;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.util.HashMap;
import java.util.Map;

@ControllerAdvice
public class ExceptionControllerAdvice extends ResponseEntityExceptionHandler {

    private static final String BAD_REQUEST_CODE = "BAD_REQUEST";

    @ExceptionHandler(RegistrationTeamNameExistsException.class)
    public ResponseEntity<Object> registrationTeamNameExists(RegistrationTeamNameExistsException ex) {
        return new ResponseEntity<>(new ErrorResponse("The team name is already in use.", "registration_team_name_exists"),
                HttpStatus.CONFLICT);
    }

    @ExceptionHandler(RegistrationTeamFullException.class)
    public ResponseEntity<Object> registrationTeamFull(RegistrationTeamFullException ex) {
        return new ResponseEntity<>(new ErrorResponse("The selected team is full.", "registration_team_full"),
                HttpStatus.CONFLICT);
    }

    @ExceptionHandler(ValidateBadRequestException.class)
    public ResponseEntity<Object> validationError(ValidateBadRequestException ex) {
        return errorResponse(ex, BAD_REQUEST_CODE, HttpStatus.BAD_REQUEST);
    }

    private ResponseEntity<Object> errorResponse(Exception ex, String code, HttpStatus status) {
        RestServerExceptionLogger.errorMessage(this.getClass(), ex);
        return new ResponseEntity<>(new ErrorResponse(code, ex), status);
    }

    private ResponseEntity<Object> errorResponseWithExceptionMessage(Exception ex, String code, HttpStatus status) {
        RestServerExceptionLogger.errorMessage(this.getClass(), ex);
        return new ResponseEntity<>(new ErrorResponse(ex.getMessage(), code, ex), status);
    }

    @Override
    @Nullable //NOSONAR - Matches ResponseEntityExceptionHandler contract, which is also @Nullable despite its @NonNullApi package.
    protected ResponseEntity<Object> handleHttpMessageNotReadable(
            HttpMessageNotReadableException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return errorResponse(ex, "MESSAGE_NOT_READABLE", HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(NullPointerException.class)
    public ResponseEntity<Object> handleNullPointer(NullPointerException ex) {
        return errorResponse(ex, "INTERNAL_SERVER_ERROR", HttpStatus.INTERNAL_SERVER_ERROR);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Object> handleIllegalArgumentException(IllegalArgumentException ex) {
        return errorResponse(ex, BAD_REQUEST_CODE, HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Object> unknownException(Exception ex) {
        return errorResponse(ex, "INTERNAL_SERVER_ERROR", HttpStatus.INTERNAL_SERVER_ERROR);
    }

    @ExceptionHandler(BadRequestException.class)
    public ResponseEntity<Object> badRequestException(Exception ex) {
        return errorResponse(ex, BAD_REQUEST_CODE, HttpStatus.BAD_REQUEST);
    }

    @Override
    @Nullable //NOSONAR - Matches ResponseEntityExceptionHandler contract, which is also @Nullable despite its @NonNullApi package.
    protected ResponseEntity<Object> handleHttpRequestMethodNotSupported(
            HttpRequestMethodNotSupportedException ex, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        return errorResponse(ex, "METHOD_NOT_ALLOWED", HttpStatus.METHOD_NOT_ALLOWED);
    }

    @Override
    @Nullable //NOSONAR - Matches ResponseEntityExceptionHandler contract, which is also @Nullable despite its @NonNullApi package.
    protected ResponseEntity<Object> handleHttpMediaTypeNotSupported(
            HttpMediaTypeNotSupportedException ex, HttpHeaders headers, HttpStatusCode status,
            WebRequest request) {
        return errorResponse(ex, "UNSUPPORTED_MEDIA_TYPE", HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Object> accessDeniedException(AccessDeniedException ex) {
        RestServerExceptionLogger.errorMessage(this.getClass(), ex);
        return new ResponseEntity<>(new ErrorResponse("Access denied.", "access_denied"), HttpStatus.FORBIDDEN);
    }

    @ExceptionHandler(NotFoundException.class)
    public ResponseEntity<Object> notFoundException(Exception ex) {
        //Generated on this way, as endpoints that produces multiples formats (i.e. produces = {MediaType.APPLICATION_PDF_VALUE,
        // MediaType.APPLICATION_JSON_VALUE}) must specify that the exception is JSON.
        return ResponseEntity.status(HttpStatus.NOT_FOUND).contentType(MediaType.APPLICATION_JSON)
                .body(new ErrorResponse(ex.getMessage(), "not_found"));
    }

    @ExceptionHandler(NoContentException.class)
    public ResponseEntity<Object> noContent(Exception ex) {
        return new ResponseEntity<>(HttpStatus.NO_CONTENT);
    }


    @ExceptionHandler(UserBlockedException.class)
    public ResponseEntity<Object> userBlockedException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "user_blocked", HttpStatus.UNAUTHORIZED);
    }

    @ExceptionHandler(LevelNotFinishedException.class)
    public ResponseEntity<Object> levelNotFinishedException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "level_not_finished", HttpStatus.NO_CONTENT);
    }

    @ExceptionHandler(InvalidMacException.class)
    public ResponseEntity<Object> invalidMacException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "invalid_mac", HttpStatus.CONFLICT);
    }

    @ExceptionHandler(InvalidIpException.class)
    public ResponseEntity<Object> invalidIpException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "invalid_ip", HttpStatus.UNAUTHORIZED);
    }

    @ExceptionHandler(InvalidJwtException.class)
    public ResponseEntity<Object> invalidJwtException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "invalid_jwt", HttpStatus.UNAUTHORIZED);
    }

    @ExceptionHandler(GuestDisabledException.class)
    public ResponseEntity<Object> guestDisabledException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "guest_disabled", HttpStatus.UNAUTHORIZED);
    }

    @ExceptionHandler(TokenExpiredException.class)
    public ResponseEntity<Object> tokenExpiredException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "token_expired", HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(InvalidRequestException.class)
    public ResponseEntity<Object> invalidRequestException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "invalid_request", HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(InvalidGroupException.class)
    public ResponseEntity<Object> invalidGroupException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "invalid_group", HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(InvalidChallengeDistanceException.class)
    public ResponseEntity<Object> invalidChallengeDistanceException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "invalid_challenge_distance", HttpStatus.BAD_REQUEST);
    }


    @ExceptionHandler(InvalidFightException.class)
    public ResponseEntity<Object> invalidFightException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "invalid_fight", HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(InvalidCsvFieldException.class)
    public ResponseEntity<Object> invalidCsvFieldException(Exception ex) {
        RestServerExceptionLogger.errorMessage(this.getClass(), ex);
        return new ResponseEntity<>(new ErrorResponse(ex.getMessage(), "Invalid field: " + ((InvalidCsvFieldException) ex).getHeader(), ex),
                HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(InvalidCsvRowException.class)
    public ResponseEntity<Object> invalidCsvRowException(Exception ex) {
        RestServerExceptionLogger.errorMessage(this.getClass(), ex);
        return new ResponseEntity<>(new ErrorResponse(ex.getMessage(), "Elements failed: " + ((InvalidCsvRowException) ex).getNumberOfFailedRows(), ex),
                HttpStatus.BAD_REQUEST);
    }

    @ExceptionHandler(InvalidPasswordException.class)
    public ResponseEntity<Object> invalidPasswordException(Exception ex) {
        return errorResponseWithExceptionMessage(ex, "invalid_password", HttpStatus.BAD_REQUEST);
    }


    @Override
    @Nullable //NOSONAR - Matches ResponseEntityExceptionHandler contract, which is also @Nullable despite its @NonNullApi package.
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            final MethodArgumentNotValidException ex, @NonNull final HttpHeaders headers, @NonNull final HttpStatusCode status,
            @NonNull final WebRequest request) {
        final Map<String, String> errors = new HashMap<>();

        ex.getBindingResult().getFieldErrors().forEach(error -> {
            final String fieldName = error.getField();
            final String errorMessage = error.getDefaultMessage();
            if (errorMessage != null) {
                errors.put(fieldName, errorMessage);
            }
        });

        return new ResponseEntity<>(new ErrorResponse(errors.toString(), "input_data_is_invalid"), HttpStatus.BAD_REQUEST);
    }
}
