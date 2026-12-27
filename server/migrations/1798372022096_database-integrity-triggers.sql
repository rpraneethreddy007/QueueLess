
-- Up Migration

-- ============================================================
-- 1. AUTOMATIC updated_at TIMESTAMPS
-- ============================================================

-- Reusable trigger function for tables that contain updated_at.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

-- Attach the function to every table with an updated_at column.
CREATE TRIGGER trg_users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_organizations_set_updated_at
BEFORE UPDATE ON organizations
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_services_set_updated_at
BEFORE UPDATE ON services
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_queue_entries_set_updated_at
BEFORE UPDATE ON queue_entries
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


-- ============================================================
-- 2. VALIDATE COUNTER STAFF ASSIGNMENTS
-- ============================================================

-- A counter's assigned staff member must have an ACTIVE STAFF
-- membership in the organization that owns the counter's service.
CREATE OR REPLACE FUNCTION validate_counter_staff_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    service_organization_id UUID;
BEGIN
    -- An unassigned counter is valid.
    IF NEW.assigned_staff_user_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- Find the organization that owns this service.
    SELECT organization_id
    INTO service_organization_id
    FROM services
    WHERE id = NEW.service_id;

    -- Confirm that the assigned user is active STAFF in that org.
    IF NOT EXISTS (
        SELECT 1
        FROM organization_members
        WHERE organization_id = service_organization_id
          AND user_id = NEW.assigned_staff_user_id
          AND role = 'STAFF'
          AND membership_status = 'ACTIVE'
    ) THEN
        RAISE EXCEPTION
            'Assigned counter staff must be an active STAFF member of the service organization.'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_counter_staff_assignment
BEFORE INSERT OR UPDATE OF service_id, assigned_staff_user_id
ON service_counters
FOR EACH ROW
EXECUTE FUNCTION validate_counter_staff_assignment();


-- ============================================================
-- 3. PROTECT MEMBERSHIPS USED BY COUNTER ASSIGNMENTS
-- ============================================================

-- Prevent removing or changing a membership while that user
-- is assigned to a counter in the same organization.
CREATE OR REPLACE FUNCTION protect_assigned_staff_membership()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    -- No assigned counter means the membership can be changed.
    IF NOT EXISTS (
        SELECT 1
        FROM service_counters AS sc
        INNER JOIN services AS s
            ON s.id = sc.service_id
        WHERE sc.assigned_staff_user_id = OLD.user_id
          AND s.organization_id = OLD.organization_id
    ) THEN
        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        END IF;

        RETURN NEW;
    END IF;

    -- An assigned staff member cannot have this membership deleted.
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION
            'Unassign this staff member from all organization counters before deleting the membership.'
            USING ERRCODE = '23514';
    END IF;

    -- Do not allow changes that make the membership ineligible.
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.role IS DISTINCT FROM 'STAFF'
       OR NEW.membership_status IS DISTINCT FROM 'ACTIVE'
    THEN
        RAISE EXCEPTION
            'Unassign this staff member from all organization counters before changing the active STAFF membership.'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_assigned_staff_membership
BEFORE UPDATE OF organization_id, user_id, role, membership_status
OR DELETE
ON organization_members
FOR EACH ROW
EXECUTE FUNCTION protect_assigned_staff_membership();


-- ============================================================
-- 4. PROTECT SERVICE ORGANIZATION CHANGES
-- ============================================================

-- Moving a service to another organization must not leave its
-- counters assigned to staff who are not eligible in that org.
CREATE OR REPLACE FUNCTION validate_service_organization_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.organization_id IS NOT DISTINCT FROM OLD.organization_id THEN
        RETURN NEW;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM service_counters AS sc
        WHERE sc.service_id = OLD.id
          AND sc.assigned_staff_user_id IS NOT NULL
          AND NOT EXISTS (
              SELECT 1
              FROM organization_members AS om
              WHERE om.organization_id = NEW.organization_id
                AND om.user_id = sc.assigned_staff_user_id
                AND om.role = 'STAFF'
                AND om.membership_status = 'ACTIVE'
          )
    ) THEN
        RAISE EXCEPTION
            'All assigned counter staff must be active STAFF members of the new service organization.'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_service_organization_change
BEFORE UPDATE OF organization_id
ON services
FOR EACH ROW
EXECUTE FUNCTION validate_service_organization_change();


-- Down Migration

-- Remove triggers first.
DROP TRIGGER IF EXISTS trg_validate_service_organization_change
ON services;

DROP TRIGGER IF EXISTS trg_protect_assigned_staff_membership
ON organization_members;

DROP TRIGGER IF EXISTS trg_validate_counter_staff_assignment
ON service_counters;

DROP TRIGGER IF EXISTS trg_queue_entries_set_updated_at
ON queue_entries;

DROP TRIGGER IF EXISTS trg_services_set_updated_at
ON services;

DROP TRIGGER IF EXISTS trg_organizations_set_updated_at
ON organizations;

DROP TRIGGER IF EXISTS trg_users_set_updated_at
ON users;

-- Then remove their functions.
DROP FUNCTION IF EXISTS validate_service_organization_change();

DROP FUNCTION IF EXISTS protect_assigned_staff_membership();

DROP FUNCTION IF EXISTS validate_counter_staff_assignment();

DROP FUNCTION IF EXISTS set_updated_at();
