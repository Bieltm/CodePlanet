CREATE TABLE IF NOT EXISTS students (
                                        id INTEGER PRIMARY KEY,
                                        name TEXT NOT NULL,
                                        class_name TEXT NOT NULL,
                                        class_name_norm TEXT
);

CREATE TABLE IF NOT EXISTS missions (
                                        id INTEGER PRIMARY KEY,
                                        title TEXT NOT NULL,
                                        concept TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attempts (
                                        id INTEGER PRIMARY KEY,
                                        student_id INTEGER NOT NULL,
                                        mission_id INTEGER NOT NULL,
                                        success INTEGER NOT NULL,
                                        level INTEGER NOT NULL DEFAULT 0,
                                        error_type TEXT,
                                        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                                        FOREIGN KEY (student_id) REFERENCES students(id),
    FOREIGN KEY (mission_id) REFERENCES missions(id)
    );

CREATE TABLE IF NOT EXISTS assignments (
                                           student_id INTEGER NOT NULL,
                                           mission_id INTEGER NOT NULL,
                                           level INTEGER NOT NULL DEFAULT 0,
                                           PRIMARY KEY (student_id, mission_id, level),
    FOREIGN KEY (student_id) REFERENCES students(id),
    FOREIGN KEY (mission_id) REFERENCES missions(id)
    );

CREATE TABLE IF NOT EXISTS hints (
    id INTEGER PRIMARY KEY,
    student_id INTEGER NOT NULL,
    mission_id INTEGER NOT NULL,
    error_type TEXT,
    student_question TEXT,
    hint_text TEXT NOT NULL,
    hypothesis TEXT,
    source TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id),
    FOREIGN KEY (mission_id) REFERENCES missions(id)
);

CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT
);

CREATE TABLE IF NOT EXISTS teachers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS teacher_classes (
    teacher_id INTEGER NOT NULL,
    class_name TEXT NOT NULL,
    class_name_norm TEXT NOT NULL,
    PRIMARY KEY (teacher_id, class_name_norm),
    FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY,
    recipient_type TEXT NOT NULL CHECK (recipient_type IN ('student', 'class', 'all')),
    student_id INTEGER,
    class_name TEXT,
    mission_id INTEGER,
    level INTEGER,
    body TEXT NOT NULL,
    recipient_count INTEGER NOT NULL DEFAULT 0,
    teacher_id INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    CHECK (
        (recipient_type = 'student' AND student_id IS NOT NULL)
        OR (recipient_type = 'class' AND class_name IS NOT NULL)
        OR recipient_type = 'all'
    ),
    FOREIGN KEY (student_id) REFERENCES students(id),
    FOREIGN KEY (mission_id) REFERENCES missions(id),
    FOREIGN KEY (teacher_id) REFERENCES teachers(id)
);

CREATE TABLE IF NOT EXISTS message_reads (
    message_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    read_at TEXT DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (message_id, student_id),
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS mission_resets (
    id INTEGER PRIMARY KEY,
    student_id INTEGER NOT NULL,
    mission_id INTEGER NOT NULL,
    message_id INTEGER NOT NULL,
    attempt_id INTEGER NOT NULL DEFAULT 0,
    level INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id),
    FOREIGN KEY (mission_id) REFERENCES missions(id),
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO missions VALUES
    (1, 'Base central', 'sequences'),
    (2, 'Hivernacle', 'loops'),
    (3, 'Magatzem', 'arrays_conditionals');

INSERT OR IGNORE INTO teachers (id, name) VALUES
    (1, 'Professora 1'),
    (2, 'Professor 2');
