
-- ============================================================
-- QUEUELESS: INITIAL DATABASE SCHEMA
-- PostgreSQL
--
-- Day-of-week convention:
-- 0 = Sunday, 1 = Monday, ..., 6 = Saturday
--
-- All timestamps use TIMESTAMPTZ.
-- Organization operating hours use local TIME values.
-- ============================================================


-- =========================
-- UP MIGRATION
-- =========================

-- ------------------------------------------------------------
-- 1. USERS
-- Stores customer, staff, owner and administrator accounts.
-- ------------------------------------------------------------

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    full_name VARCHAR(120) NOT NULL,

    email VARCHAR(255) NOT NULL,

    password_hash TEXT NOT NULL,

    email_verified_at TIMESTAMPTZ,

    account_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_users_name
        CHECK (LENGTH(TRIM(full_name)) > 0),

    CONSTRAINT chk_users_email
        CHECK (
            email = LOWER(TRIM(email))
            AND LENGTH(email) > 0
        ),

    CONSTRAINT chk_users_password_hash
        CHECK (LENGTH(password_hash) > 0),

    CONSTRAINT chk_users_account_status
        CHECK (account_status IN ('ACTIVE', 'DEACTIVATED'))
);

-- Email uniqueness is case-insensitive.
CREATE UNIQUE INDEX uq_users_email
ON users (LOWER(email));


-- ------------------------------------------------------------
-- 2. EMAIL VERIFICATION TOKENS
-- Store token hashes, never raw verification tokens.
-- ------------------------------------------------------------

CREATE TABLE email_verification_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL,

    token_hash TEXT NOT NULL UNIQUE,

    expires_at TIMESTAMPTZ NOT NULL,

    used_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_verification_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_verification_expiry
        CHECK (expires_at > created_at)
);

CREATE INDEX idx_verification_user
ON email_verification_tokens (user_id);


-- ------------------------------------------------------------
-- 3. ORGANIZATIONS
-- Organizations represent businesses or service providers.
-- ------------------------------------------------------------

CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(150) NOT NULL,

    slug VARCHAR(180) NOT NULL UNIQUE,

    category VARCHAR(80) NOT NULL,

    description TEXT,

    address_text TEXT,

    contact_email VARCHAR(255),

    timezone VARCHAR(80) NOT NULL DEFAULT 'Asia/Kolkata',

    approval_status VARCHAR(30) NOT NULL
        DEFAULT 'PENDING_APPROVAL',

    rejection_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_organization_name
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT chk_organization_slug
        CHECK (
            slug = LOWER(slug)
            AND LENGTH(TRIM(slug)) > 0
        ),

    CONSTRAINT chk_organization_status
        CHECK (
            approval_status IN (
                'PENDING_APPROVAL',
                'APPROVED',
                'REJECTED',
                'SUSPENDED'
            )
        )
);


-- ------------------------------------------------------------
-- 4. ORGANIZATION MEMBERS
-- Connects users to organizations with OWNER or STAFF roles.
-- ------------------------------------------------------------

CREATE TABLE organization_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL,

    user_id UUID NOT NULL,

    role VARCHAR(20) NOT NULL,

    membership_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_member_organization
        FOREIGN KEY (organization_id)
        REFERENCES organizations(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_member_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_organization_member
        UNIQUE (organization_id, user_id),

    CONSTRAINT chk_member_role
        CHECK (role IN ('OWNER', 'STAFF')),

    CONSTRAINT chk_membership_status
        CHECK (
            membership_status IN (
                'ACTIVE',
                'INVITED',
                'REMOVED'
            )
        )
);

-- An organization can have only one active OWNER.
CREATE UNIQUE INDEX uq_active_organization_owner
ON organization_members (organization_id)
WHERE role = 'OWNER'
AND membership_status = 'ACTIVE';

CREATE INDEX idx_members_user
ON organization_members (user_id);


-- ------------------------------------------------------------
-- 5. ORGANIZATION INVITATIONS
-- Supports invitations sent by organization owners.
-- ------------------------------------------------------------

CREATE TABLE organization_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL,

    email VARCHAR(255) NOT NULL,

    role VARCHAR(20) NOT NULL DEFAULT 'STAFF',

    token_hash TEXT NOT NULL UNIQUE,

    expires_at TIMESTAMPTZ NOT NULL,

    accepted_at TIMESTAMPTZ,

    invited_by_user_id UUID NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_invitation_organization
        FOREIGN KEY (organization_id)
        REFERENCES organizations(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_invitation_user
        FOREIGN KEY (invited_by_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_invitation_email
        CHECK (
            email = LOWER(TRIM(email))
            AND LENGTH(email) > 0
        ),

    CONSTRAINT chk_invitation_role
        CHECK (role = 'STAFF'),

    CONSTRAINT chk_invitation_expiry
        CHECK (expires_at > created_at)
);

CREATE INDEX idx_invitations_organization
ON organization_invitations (organization_id);


-- ------------------------------------------------------------
-- 6. SERVICES
-- Each organization can offer multiple services.
-- ------------------------------------------------------------

CREATE TABLE services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL,

    name VARCHAR(150) NOT NULL,

    slug VARCHAR(180) NOT NULL,

    description TEXT,

    token_prefix VARCHAR(8) NOT NULL,

    base_duration_minutes INTEGER NOT NULL,

    max_queue_capacity INTEGER NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    allow_customer_cancel BOOLEAN NOT NULL DEFAULT TRUE,

    public_display_enabled BOOLEAN NOT NULL DEFAULT TRUE,

    estimate_enabled BOOLEAN NOT NULL DEFAULT TRUE,

    customer_instructions TEXT,

    extra_settings JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_service_organization
        FOREIGN KEY (organization_id)
        REFERENCES organizations(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_service_organization_slug
        UNIQUE (organization_id, slug),

    -- Required for composite foreign-key validation.
    CONSTRAINT uq_service_id_organization
        UNIQUE (id, organization_id),

    CONSTRAINT chk_service_name
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT chk_service_slug
        CHECK (
            slug = LOWER(slug)
            AND LENGTH(TRIM(slug)) > 0
        ),

    CONSTRAINT chk_service_token_prefix
        CHECK (
            token_prefix ~ '^[A-Z0-9]{1,8}$'
        ),

    CONSTRAINT chk_service_duration
        CHECK (base_duration_minutes > 0),

    CONSTRAINT chk_service_capacity
        CHECK (max_queue_capacity > 0),

    CONSTRAINT chk_service_extra_settings
        CHECK (JSONB_TYPEOF(extra_settings) = 'object')
);

CREATE INDEX idx_services_organization
ON services (organization_id);


-- ------------------------------------------------------------
-- 7. SERVICE OPERATING HOURS
-- One row represents one day of the week for a service.
-- ------------------------------------------------------------

CREATE TABLE service_operating_hours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    service_id UUID NOT NULL,

    day_of_week SMALLINT NOT NULL,

    opens_at TIME,

    closes_at TIME,

    is_closed BOOLEAN NOT NULL DEFAULT FALSE,

    CONSTRAINT fk_operating_hours_service
        FOREIGN KEY (service_id)
        REFERENCES services(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_service_operating_day
        UNIQUE (service_id, day_of_week),

    CONSTRAINT chk_operating_day
        CHECK (day_of_week BETWEEN 0 AND 6),

    CONSTRAINT chk_operating_times
        CHECK (
            (
                is_closed = TRUE
                AND opens_at IS NULL
                AND closes_at IS NULL
            )
            OR
            (
                is_closed = FALSE
                AND opens_at IS NOT NULL
                AND closes_at IS NOT NULL
                AND opens_at < closes_at
            )
        )
);


-- ------------------------------------------------------------
-- 8. SERVICE COUNTERS
-- Each service can have multiple counters.
-- ------------------------------------------------------------

CREATE TABLE service_counters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    service_id UUID NOT NULL,

    name VARCHAR(80) NOT NULL,

    assigned_staff_user_id UUID,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_counter_service
        FOREIGN KEY (service_id)
        REFERENCES services(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_counter_staff
        FOREIGN KEY (assigned_staff_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    -- Required to validate counter/service consistency.
    CONSTRAINT uq_counter_id_service
        UNIQUE (id, service_id),

    CONSTRAINT chk_counter_name
        CHECK (LENGTH(TRIM(name)) > 0)
);

CREATE INDEX idx_counters_service
ON service_counters (service_id);

CREATE INDEX idx_counters_assigned_staff
ON service_counters (assigned_staff_user_id);


-- ------------------------------------------------------------
-- 9. QUEUE SESSIONS
-- One service has one queue session per local business date.
-- ------------------------------------------------------------

CREATE TABLE queue_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    service_id UUID NOT NULL,

    organization_id UUID NOT NULL,

    session_date DATE NOT NULL,

    session_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    is_paused BOOLEAN NOT NULL DEFAULT FALSE,

    manual_override VARCHAR(20) NOT NULL DEFAULT 'NONE',

    next_token_number BIGINT NOT NULL DEFAULT 1,

    next_queue_order BIGINT NOT NULL DEFAULT 1,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    closed_at TIMESTAMPTZ,

    CONSTRAINT fk_session_service_organization
        FOREIGN KEY (service_id, organization_id)
        REFERENCES services(id, organization_id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_service_session_date
        UNIQUE (service_id, session_date),

    -- Required for queue-entry consistency checks.
    CONSTRAINT uq_session_service_organization
        UNIQUE (id, service_id, organization_id),

    CONSTRAINT chk_session_status
        CHECK (session_status IN ('ACTIVE', 'FINISHED')),

    CONSTRAINT chk_session_override
        CHECK (
            manual_override IN (
                'NONE',
                'FORCE_OPEN',
                'FORCE_CLOSED'
            )
        ),

    CONSTRAINT chk_session_token_number
        CHECK (next_token_number > 0),

    CONSTRAINT chk_session_queue_order
        CHECK (next_queue_order > 0),

    CONSTRAINT chk_session_closed_at
        CHECK (
            (session_status = 'ACTIVE' AND closed_at IS NULL)
            OR
            (session_status = 'FINISHED' AND closed_at IS NOT NULL)
        )
);

CREATE INDEX idx_sessions_organization
ON queue_sessions (organization_id);


-- ------------------------------------------------------------
-- 10. QUEUE ENTRIES
-- Every customer joining a queue creates one queue entry.
-- ------------------------------------------------------------

CREATE TABLE queue_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    queue_session_id UUID NOT NULL,

    service_id UUID NOT NULL,

    organization_id UUID NOT NULL,

    customer_user_id UUID NOT NULL,

    token_number BIGINT NOT NULL,

    token_code VARCHAR(24) NOT NULL,

    queue_order BIGINT NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'WAITING',

    counter_id UUID,

    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    called_at TIMESTAMPTZ,

    service_started_at TIMESTAMPTZ,

    completed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_entry_session_consistency
        FOREIGN KEY (
            queue_session_id,
            service_id,
            organization_id
        )
        REFERENCES queue_sessions (
            id,
            service_id,
            organization_id
        )
        ON DELETE RESTRICT,

    CONSTRAINT fk_entry_customer
        FOREIGN KEY (customer_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_entry_counter_service
        FOREIGN KEY (counter_id, service_id)
        REFERENCES service_counters(id, service_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_entry_token_number
        CHECK (token_number > 0),

    CONSTRAINT chk_entry_queue_order
        CHECK (queue_order > 0),

    CONSTRAINT chk_entry_token_code
        CHECK (LENGTH(TRIM(token_code)) > 0),

    CONSTRAINT chk_entry_status
        CHECK (
            status IN (
                'WAITING',
                'CALLED',
                'SERVING',
                'COMPLETED',
                'CANCELLED',
                'SKIPPED'
            )
        ),

    CONSTRAINT chk_entry_counter_assignment
        CHECK (
            status NOT IN ('CALLED', 'SERVING')
            OR counter_id IS NOT NULL
        )
);

-- One token number per queue session.
CREATE UNIQUE INDEX uq_token_per_session
ON queue_entries (queue_session_id, token_number);

-- Token codes must also be unique within a session.
CREATE UNIQUE INDEX uq_token_code_per_session
ON queue_entries (queue_session_id, token_code);

-- A customer may have only one active queue entry
-- in the same organization.
CREATE UNIQUE INDEX uq_active_queue_per_customer_org
ON queue_entries (customer_user_id, organization_id)
WHERE status IN ('WAITING', 'CALLED', 'SERVING');

-- A counter may have only one CALLED or SERVING entry.
CREATE UNIQUE INDEX uq_active_ticket_per_counter
ON queue_entries (counter_id)
WHERE counter_id IS NOT NULL
AND status IN ('CALLED', 'SERVING');

-- Efficient retrieval of the waiting queue in FCFS order.
CREATE INDEX idx_waiting_queue_order
ON queue_entries (queue_session_id, queue_order)
WHERE status = 'WAITING';

CREATE INDEX idx_entries_customer
ON queue_entries (customer_user_id);

CREATE INDEX idx_entries_organization
ON queue_entries (organization_id);

CREATE INDEX idx_entries_service
ON queue_entries (service_id);


-- ------------------------------------------------------------
-- 11. QUEUE ENTRY EVENTS
-- Maintains an audit history of queue state changes.
-- ------------------------------------------------------------

CREATE TABLE queue_entry_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    queue_entry_id UUID NOT NULL,

    actor_user_id UUID,

    from_status VARCHAR(20),

    to_status VARCHAR(20) NOT NULL,

    action VARCHAR(40) NOT NULL,

    note TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_event_queue_entry
        FOREIGN KEY (queue_entry_id)
        REFERENCES queue_entries(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_event_actor
        FOREIGN KEY (actor_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_event_from_status
        CHECK (
            from_status IS NULL
            OR from_status IN (
                'WAITING',
                'CALLED',
                'SERVING',
                'COMPLETED',
                'CANCELLED',
                'SKIPPED'
            )
        ),

    CONSTRAINT chk_event_to_status
        CHECK (
            to_status IN (
                'WAITING',
                'CALLED',
                'SERVING',
                'COMPLETED',
                'CANCELLED',
                'SKIPPED'
            )
        ),

    CONSTRAINT chk_event_action
        CHECK (LENGTH(TRIM(action)) > 0)
);

CREATE INDEX idx_events_queue_entry
ON queue_entry_events (queue_entry_id, created_at);


-- ------------------------------------------------------------
-- 12. NOTIFICATIONS
-- Stores in-app notifications for users.
-- ------------------------------------------------------------

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL,

    type VARCHAR(50) NOT NULL,

    title VARCHAR(160) NOT NULL,

    message TEXT NOT NULL,

    related_queue_entry_id UUID,

    read_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_notification_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_notification_queue_entry
        FOREIGN KEY (related_queue_entry_id)
        REFERENCES queue_entries(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_notification_type
        CHECK (LENGTH(TRIM(type)) > 0),

    CONSTRAINT chk_notification_title
        CHECK (LENGTH(TRIM(title)) > 0),

    CONSTRAINT chk_notification_message
        CHECK (LENGTH(TRIM(message)) > 0)
);

CREATE INDEX idx_notifications_user_created
ON notifications (user_id, created_at DESC);

CREATE INDEX idx_notifications_unread
ON notifications (user_id)
WHERE read_at IS NULL;


-- =========================
-- DOWN MIGRATION
-- Drops tables in reverse dependency order.
-- =========================

DROP TABLE IF EXISTS notifications;

DROP TABLE IF EXISTS queue_entry_events;

DROP TABLE IF EXISTS queue_entries;

DROP TABLE IF EXISTS queue_sessions;

DROP TABLE IF EXISTS service_counters;

DROP TABLE IF EXISTS service_operating_hours;

DROP TABLE IF EXISTS services;

DROP TABLE IF EXISTS organization_invitations;

DROP TABLE IF EXISTS organization_members;

DROP TABLE IF EXISTS organizations;

DROP TABLE IF EXISTS email_verification_tokens;

DROP TABLE IF EXISTS users;
