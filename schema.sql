CREATE TABLE IF NOT EXISTS students (
                                        id INTEGER PRIMARY KEY,
                                        name TEXT NOT NULL,
                                        class_name TEXT NOT NULL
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
                                        error_type TEXT,
                                        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                                        FOREIGN KEY (student_id) REFERENCES students(id),
    FOREIGN KEY (mission_id) REFERENCES missions(id)
    );

CREATE TABLE IF NOT EXISTS assignments (
                                           student_id INTEGER NOT NULL,
                                           mission_id INTEGER NOT NULL,
                                           PRIMARY KEY (student_id, mission_id),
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

INSERT OR IGNORE INTO missions VALUES
    (1, 'Base central', 'sequences'),
    (2, 'Hivernacle', 'loops'),
    (3, 'Magatzem', 'arrays_conditionals');