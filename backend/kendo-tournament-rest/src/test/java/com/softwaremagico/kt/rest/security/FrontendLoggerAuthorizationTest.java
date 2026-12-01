package com.softwaremagico.kt.rest.security;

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

import com.softwaremagico.kt.core.controller.models.LogDTO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.testng.AbstractTestNGSpringContextTests;
import org.springframework.test.web.servlet.MockMvc;
import org.testng.annotations.Test;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Test(groups = "restServicesUnit")
public class FrontendLoggerAuthorizationTest extends AbstractTestNGSpringContextTests {
    @Autowired
    private MockMvc mvc;

    @Test
    public void anonymousUserCannotWriteLogs() throws Exception {
        mvc.perform(post("/logger/info").contentType(MediaType.APPLICATION_JSON).content("{\"message\":\"event\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    public void authenticatedViewerCanWriteLogs() throws Exception {
        mvc.perform(post("/logger/error").with(user("viewer").authorities(() -> "VIEWER"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"message\":\"event\"}"))
                .andExpect(status().isOk());
    }

    @Test
    public void oversizedMessageIsRejected() throws Exception {
        mvc.perform(post("/logger/warning").with(user("viewer").authorities(() -> "VIEWER"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"" + "a".repeat(LogDTO.MAX_MESSAGE_LENGTH + 1) + "\"}"))
                .andExpect(status().isBadRequest());
    }
}
