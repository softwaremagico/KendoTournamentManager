package com.softwaremagico.kt.rest.security;

/*-
 * #%L
 * Kendo Tournament Manager (Rest)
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

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.testng.AbstractTestNGSpringContextTests;
import org.springframework.test.web.servlet.MockMvc;
import org.testng.annotations.Test;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Test(groups = "restServicesUnit")
public class RegistrationReviewAuthorizationTest extends AbstractTestNGSpringContextTests {
    @Autowired
    private MockMvc mvc;

    @Test
    public void anonymousUserCannotReadRequests() throws Exception {
        mvc.perform(get("/registration-reviews")).andExpect(status().isUnauthorized());
    }

    @Test
    public void viewerCannotReadOrProcessRequests() throws Exception {
        mvc.perform(get("/registration-reviews").with(user("viewer").authorities(() -> "VIEWER")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/registration-reviews/1/approve").with(user("viewer").authorities(() -> "VIEWER")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/registration-reviews/1/reject").with(user("viewer").authorities(() -> "VIEWER")))
                .andExpect(status().isForbidden());
    }

    @Test
    public void editorCanReadRequests() throws Exception {
        mvc.perform(get("/registration-reviews").with(user("editor").authorities(() -> "EDITOR")))
                .andExpect(status().isOk());
    }
}
