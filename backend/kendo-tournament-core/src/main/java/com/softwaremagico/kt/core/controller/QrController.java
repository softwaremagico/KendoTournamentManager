package com.softwaremagico.kt.core.controller;

/*-
 * #%L
 * Kendo Tournament Manager (Core)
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

import com.softwaremagico.kt.core.controller.models.QrCodeDTO;
import com.softwaremagico.kt.core.controller.models.TemporalToken;
import com.softwaremagico.kt.core.exceptions.ParticipantNotFoundException;
import com.softwaremagico.kt.core.exceptions.TournamentNotFoundException;
import com.softwaremagico.kt.core.exceptions.UnexpectedValueException;
import com.softwaremagico.kt.core.security.GuestTicketProvider;
import com.softwaremagico.kt.core.security.RegistrationTicketProvider;
import com.softwaremagico.kt.core.providers.ParticipantProvider;
import com.softwaremagico.kt.core.providers.QrProvider;
import com.softwaremagico.kt.core.providers.TournamentProvider;
import com.softwaremagico.kt.persistence.entities.Participant;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.values.ImageFormat;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Controller;
import org.w3c.dom.Document;

import javax.imageio.ImageIO;
import javax.xml.XMLConstants;
import javax.xml.transform.Transformer;
import javax.xml.transform.TransformerException;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamResult;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.StringWriter;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@Controller
public class QrController {

    private static final String TOURNAMENT_FIGHTS_URL = "/#/tournaments/fights";
    private static final String REGISTRATION_URL = "/#/register";
    private static final String PARTICIPANT_STATISTICS_URL = "/#/participants/statistics";
    private static final String LOGO_RESOURCE = "/kote.svg";
    private static final String QR_FORMAT = "png";
    private static final String TOURNAMENT_NOT_FOUND = "No tournament found with id '";
    private static final Integer QR_SIZE = 500;
    private static final Color QR_COLOR_LIGHT_MODE = Color.decode("#001239");
    private static final Color QR_COLOR_NIGHT_MODE = Color.decode("#b0a3d5");
    private static final Color BACKGROUND_LIGHT_MODE = Color.decode("#ffffff");
    private static final Color BACKGROUND_NIGHT_MODE = Color.decode("#424242");
    private static final Color QR_BORDER = null;

    private final QrProvider qrProvider;

    @Value("${server.domain:localhost}")
    private String machineDomain;

    @Value("${server.schema:http}")
    private String schema;

    private final TournamentProvider tournamentProvider;

    private final ParticipantProvider participantProvider;

    private final GuestTicketProvider guestTicketProvider;

    private final RegistrationTicketProvider registrationTicketProvider;

    /**
     * The providers are optional in the core-only test context, where no signing bean exists.
     * ObjectProvider keeps them explicit constructor dependencies without requiring a bean.
     */
    public QrController(QrProvider qrProvider, TournamentProvider tournamentProvider, ParticipantProvider participantProvider,
                        ObjectProvider<GuestTicketProvider> guestTicketProvider) {
        this(qrProvider, tournamentProvider, participantProvider, guestTicketProvider, null);
    }

    @Autowired
    public QrController(QrProvider qrProvider, TournamentProvider tournamentProvider, ParticipantProvider participantProvider,
                        ObjectProvider<GuestTicketProvider> guestTicketProvider,
                        ObjectProvider<RegistrationTicketProvider> registrationTicketProvider) {
        this.qrProvider = qrProvider;
        this.tournamentProvider = tournamentProvider;
        this.participantProvider = participantProvider;
        this.guestTicketProvider = guestTicketProvider.getIfAvailable();
        this.registrationTicketProvider = registrationTicketProvider == null ? null : registrationTicketProvider.getIfAvailable();
    }

    public QrCodeDTO generateGuestQrCodeForTournamentFights(Integer tournamentId, Integer port, boolean nightMode) {
        //Check that exists.
        final Tournament tournament = tournamentProvider.get(tournamentId).orElseThrow(() ->
                new TournamentNotFoundException(this.getClass(), TOURNAMENT_NOT_FOUND + tournamentId + "'."));
        try {
            final String ticket = guestTicketProvider == null ? null
                    : guestTicketProvider.createGuestTicket(tournament.getId(), TenantContext.getRequiredTenantId(),
                            tournament.getGuestInvitationVersion());
            final String link = frontendOrigin(port) + TOURNAMENT_FIGHTS_URL
                    + "?tournamentId=" + tournament.getId() + "&user=guest"
                    + (ticket == null ? "" : "&ticket=" + URLEncoder.encode(ticket, StandardCharsets.UTF_8));
            final BufferedImage qrCode = qrProvider.getQr(link, QR_SIZE,
                    nightMode ? QR_COLOR_NIGHT_MODE : QR_COLOR_LIGHT_MODE,
                    LOGO_RESOURCE,
                    nightMode ? BACKGROUND_NIGHT_MODE : BACKGROUND_LIGHT_MODE);
            final QrCodeDTO qrCodeDTO = new QrCodeDTO();
            qrCodeDTO.setData(toByteArray(qrCode, QR_FORMAT));
            qrCodeDTO.setContent(link);
            return qrCodeDTO;
        } catch (IOException e) {
            throw new UnexpectedValueException(this.getClass(), e);
        }
    }

    @org.springframework.transaction.annotation.Transactional
    public QrCodeDTO renewGuestQrCodeForTournament(Integer tournamentId, Integer port, boolean nightMode) {
        final Tournament tournament = tournamentProvider.getForRegistrationUpdate(tournamentId).orElseThrow(() ->
                new TournamentNotFoundException(this.getClass(), TOURNAMENT_NOT_FOUND + tournamentId + "'."));
        tournament.renewGuestInvitation();
        tournamentProvider.save(tournament);
        return generateGuestQrCodeForTournamentFights(tournamentId, port, nightMode);
    }

    /**
     * Builds the public self-registration link for a tournament and its QR code.
     * A renewed invitation increments the tournament version, invalidating links
     * on posters that were printed before the renewal.
     */
    @org.springframework.transaction.annotation.Transactional
    public QrCodeDTO generateRegistrationQrCodeForTournament(Integer tournamentId, Integer port, boolean nightMode,
                                                             boolean renew) {
        final Tournament tournament = (renew ? tournamentProvider.getForRegistrationUpdate(tournamentId)
                : tournamentProvider.get(tournamentId)).orElseThrow(() ->
                new TournamentNotFoundException(this.getClass(), TOURNAMENT_NOT_FOUND + tournamentId + "'."));
        if (registrationTicketProvider == null) {
            throw new UnexpectedValueException(this.getClass(), "Registration links are not available in this context.");
        }
        if (renew) {
            tournament.renewRegistration();
            tournamentProvider.save(tournament);
        }
        final String ticket = registrationTicketProvider.createRegistrationTicket(tournament.getId(),
                TenantContext.getRequiredTenantId(), tournament.getRegistrationVersion());
        final String link = frontendOrigin(port) + REGISTRATION_URL
                + "?invitation=" + URLEncoder.encode(ticket, StandardCharsets.UTF_8);
        return generateQrCode(link, nightMode);
    }

    public QrCodeDTO generateQrCode(String content, boolean nightMode) {
        try {
            final BufferedImage qrCode = qrProvider.getQr(content, QR_SIZE, QR_BORDER,
                    nightMode ? QR_COLOR_NIGHT_MODE : QR_COLOR_LIGHT_MODE,
                    nightMode ? BACKGROUND_NIGHT_MODE : BACKGROUND_LIGHT_MODE,
                    LOGO_RESOURCE);
            final QrCodeDTO qrCodeDTO = new QrCodeDTO();
            qrCodeDTO.setData(toByteArray(qrCode, QR_FORMAT));
            qrCodeDTO.setImageFormat(ImageFormat.BASE64);
            qrCodeDTO.setContent(content);
            return qrCodeDTO;
        } catch (IOException e) {
            throw new UnexpectedValueException(this.getClass(), e);
        }
    }

    public QrCodeDTO generateQrCodeAsSvg(String content, boolean nightMode) {
        try {
            final Document qrCode = qrProvider.getQrAsSvg(content, QR_SIZE, QR_BORDER,
                    nightMode ? QR_COLOR_NIGHT_MODE : QR_COLOR_LIGHT_MODE,
                    nightMode ? BACKGROUND_NIGHT_MODE : BACKGROUND_LIGHT_MODE, LOGO_RESOURCE);
            final TransformerFactory transformerFactory = TransformerFactory.newInstance();
            transformerFactory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            transformerFactory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            transformerFactory.setAttribute(XMLConstants.ACCESS_EXTERNAL_STYLESHEET, "");
            final Transformer transformer = transformerFactory.newTransformer();
            final StringWriter stringWriter = new StringWriter();
            transformer.transform(new DOMSource(qrCode), new StreamResult(stringWriter));
            final QrCodeDTO qrCodeDTO = new QrCodeDTO();
            qrCodeDTO.setData(stringWriter.toString().getBytes(StandardCharsets.UTF_8));
            qrCodeDTO.setImageFormat(ImageFormat.SVG);
            qrCodeDTO.setContent(content);
            return qrCodeDTO;
        } catch (TransformerException e) {
            throw new UnexpectedValueException(this.getClass(), e);
        }
    }

    /**
     * '/participant/statistics?participantId=1'
     *
     * @param participantId
     * @param port          if the frontend is running on a different port.
     * @return
     */
    public QrCodeDTO generateParticipantQrCodeForStatistics(Integer participantId, Integer port, boolean nightMode) {
        final Participant participant = participantProvider.get(participantId).orElseThrow(() ->
                new ParticipantNotFoundException(this.getClass(), "No participant found with id '" + participantId + "'."));

        final TemporalToken temporalToken = participantProvider.generateTemporalToken(participant);

        try {
            final String link = frontendOrigin(port) + PARTICIPANT_STATISTICS_URL
                    + "?participantId=" + participantId + "&temporalToken="
                    + URLEncoder.encode(temporalToken.getContent(), StandardCharsets.UTF_8);
            final BufferedImage qrCode = qrProvider.getQr(link, QR_SIZE,
                    nightMode ? QR_COLOR_NIGHT_MODE : QR_COLOR_LIGHT_MODE,
                    LOGO_RESOURCE,
                    nightMode ? BACKGROUND_NIGHT_MODE : BACKGROUND_LIGHT_MODE);
            final QrCodeDTO qrCodeDTO = new QrCodeDTO();
            qrCodeDTO.setData(toByteArray(qrCode, QR_FORMAT));
            qrCodeDTO.setContent(link);
            return qrCodeDTO;
        } catch (IOException e) {
            throw new UnexpectedValueException(this.getClass(), e);
        }
    }

    private String frontendOrigin(Integer port) {
        // machineDomain can contain the backend port in direct Docker setups.
        // When the browser supplies its frontend port, replace rather than append it.
        final String domain = port == null ? machineDomain : machineDomain.replaceFirst(":\\d+$", "");
        return schema + "://" + domain + (port == null ? "" : ":" + port);
    }

    // convert BufferedImage to byte[]
    public static byte[] toByteArray(BufferedImage bufferedImage, String format) throws IOException {
        final ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
        ImageIO.write(bufferedImage, format, byteArrayOutputStream);
        return byteArrayOutputStream.toByteArray();
    }
}
