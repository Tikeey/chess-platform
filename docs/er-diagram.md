# ER diagram

The current schema has 15 domain tables, 15 primary keys and 29 foreign keys (generated from Django models
including the post-release migration). Update it together with the models. Service columns of Django's user table
(`first_name`, `last_name`, `is_staff`, `is_superuser`, `last_login`) and Django's own tables
are left out. In the code, Class is the model `Classroom` and ClassMembership is `Membership`.

Django protects the Task referenced by each OnboardingTask from deletion, including before the first attempt.

Export to an image: paste the block into https://mermaid.live.

```mermaid
erDiagram
    User ||--o{ TeacherRequest : "user"
    User |o--o{ TeacherRequest : "reviewed_by"
    User ||--o{ Class : "owner"
    Class ||--o{ ClassMembership : "classroom"
    User ||--o{ ClassMembership : "user"
    Class ||--o{ Lesson : "classroom"
    Lesson ||--o{ LessonRead : "lesson"
    User ||--o{ LessonRead : "user"
    Lesson ||--o{ LessonTask : "lesson"
    Task ||--o{ LessonTask : "task"
    User |o--o{ Task : "created_by"
    User ||--o{ Attempt : "user"
    Task ||--o{ Attempt : "task"
    Class |o--o{ Attempt : "classroom"
    Class ||--o{ Assignment : "classroom"
    User |o--o{ Assignment : "created_by"
    Assignment ||--o{ AssignmentTask : "assignment"
    Task ||--o{ AssignmentTask : "task"
    User ||--o{ RatingEvent : "user"
    Attempt |o--o| RatingEvent : "attempt"
    Class |o--o{ RatingEvent : "classroom"
    User ||--o| OnboardingTest : "user"
    OnboardingTest ||--o{ OnboardingTask : "test"
    Task ||--o{ OnboardingTask : "task"
    Attempt |o--o| OnboardingTask : "attempt"

    User ||--o{ Notification : "recipient"
    ClassMembership |o--o{ Notification : "membership"
    Assignment |o--o{ Notification : "assignment"
    TeacherRequest |o--o{ Notification : "teacher_request"

    Notification {
        bigint id PK
        bigint recipient_id FK
        bigint membership_id FK
        bigint assignment_id FK
        bigint teacher_request_id FK
        boolean read
        timestamptz created_at
    }
    User {
        bigint id PK
        varchar password
        varchar username UK
        boolean is_active
        timestamptz date_joined
        varchar email UK
        varchar role
        varchar language
        varchar timezone
        varchar avatar
        int rating
        varchar onboarding
        varchar access_tier
        timestamptz premium_since
    }
    TeacherRequest {
        bigint id PK
        bigint user_id FK
        varchar status
        text message
        timestamptz created_at
        bigint reviewed_by_id FK
        timestamptz reviewed_at
    }
    Class {
        bigint id PK
        varchar title
        text description
        varchar type
        varchar level
        varchar join_code UK
        bigint owner_id FK
        timestamptz created_at
    }
    ClassMembership {
        bigint id PK
        bigint classroom_id FK
        bigint user_id FK
        varchar status
        timestamptz created_at
        timestamptz decided_at
    }
    Lesson {
        bigint id PK
        bigint classroom_id FK
        varchar title
        text content
        smallint level_no
        int position
        timestamptz created_at
    }
    LessonRead {
        bigint id PK
        bigint lesson_id FK
        bigint user_id FK
        timestamptz created_at
    }
    LessonTask {
        bigint id PK
        bigint lesson_id FK
        bigint task_id FK
        int position
    }
    Task {
        bigint id PK
        varchar title
        int difficulty
        varchar position_fen
        varchar solution_moves
        varchar themes
        varchar source
        varchar source_id
        varchar source_url
        bigint created_by_id FK
        timestamptz created_at
    }
    Attempt {
        bigint id PK
        bigint user_id FK
        bigint task_id FK
        varchar status
        smallint ply
        boolean is_rated
        bigint classroom_id FK
        int rating_delta
        timestamptz created_at
        timestamptz finished_at
    }
    Assignment {
        bigint id PK
        bigint classroom_id FK
        varchar title
        text description
        timestamptz due_at
        bigint created_by_id FK
        timestamptz created_at
    }
    AssignmentTask {
        bigint id PK
        bigint assignment_id FK
        bigint task_id FK
        int position
    }
    RatingEvent {
        bigint id PK
        bigint user_id FK
        int delta
        int rating_after
        varchar reason
        bigint attempt_id FK,UK
        bigint classroom_id FK
        timestamptz created_at
    }
    OnboardingTest {
        bigint id PK
        bigint user_id FK,UK
        varchar experience
        json goals
        varchar status
        smallint mistakes
        int initial_rating
        varchar level
        timestamptz started_at
        timestamptz finished_at
    }
    OnboardingTask {
        bigint id PK
        bigint test_id FK
        bigint task_id FK
        smallint position
        bigint attempt_id FK,UK
    }
```
