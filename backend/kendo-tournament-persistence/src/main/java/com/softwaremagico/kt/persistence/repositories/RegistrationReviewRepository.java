package com.softwaremagico.kt.persistence.repositories;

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

import com.softwaremagico.kt.persistence.entities.RegistrationReview;
import com.softwaremagico.kt.persistence.entities.Team;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

/**
 * Tenant-scoped access to public registration requests.
 */
@Repository
public interface RegistrationReviewRepository extends JpaRepository<RegistrationReview, Integer> {

    List<RegistrationReview> findAllByTenantId(Integer tenantId);

    List<RegistrationReview> findByTenantIdAndStatus(Integer tenantId, RegistrationReviewStatus status);

    List<RegistrationReview> findByTenantIdAndTournamentAndStatus(Integer tenantId, Tournament tournament,
                                                                 RegistrationReviewStatus status);

    long countByTenantIdAndReservedTeamAndStatus(Integer tenantId, Team team, RegistrationReviewStatus status);

    @Query("SELECT r.tournament.id FROM RegistrationReview r WHERE r.id = :id AND r.tenantId = :tenantId")
    Optional<Integer> findTournamentId(@Param("id") Integer id, @Param("tenantId") Integer tenantId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM RegistrationReview r WHERE r.id = :id AND r.tenantId = :tenantId")
    Optional<RegistrationReview> findForUpdate(@Param("id") Integer id, @Param("tenantId") Integer tenantId);

    @Modifying
    @Query("DELETE FROM RegistrationReview r WHERE r.tenantId = :tenantId")
    long deleteByTenantId(@Param("tenantId") Integer tenantId);
}
