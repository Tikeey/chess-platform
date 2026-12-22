from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.classes import services as classes
from apps.classes.serializers import UserNameSerializer
from apps.puzzles.serializers import task_summaries

from . import services
from .serializers import AssignmentWriteSerializer


def _cell(cell):
    return {
        "status": cell["status"],
        "first_try": cell["first_try"],
        "late": cell["late"],
        "solved_at": cell["solved_at"],
    }


def assignment_data(request, assignment, with_tasks=False):
    """One assignment as the current user sees it.

    A student gets `my_progress`; the teacher gets `class_progress` (how many students
    have finished), since the teacher does not solve their own assignment."""
    user = request.user
    classroom = assignment.classroom
    manage = classes.can_manage(user, classroom)
    ids = services.task_ids(assignment)
    data = {
        "id": assignment.id,
        "title": assignment.title,
        "description": assignment.description,
        "due_at": assignment.due_at,
        "overdue": services.is_overdue(assignment),
        "classroom": {"id": classroom.id, "title": classroom.title},
        "tasks_count": len(ids),
        "can_manage": manage,
        "my_progress": None,
        "class_progress": None,
    }
    if manage:
        students = services.students(classroom)
        cells = services.results([s.id for s in students], ids, assignment.due_at)
        data["class_progress"] = {
            "students": len(students),
            "done": sum(services.summary(cells, s.id, ids)["done"] for s in students),
        }
    else:
        cells = services.results([user.id], ids, assignment.due_at)
        data["my_progress"] = services.summary(cells, user.id, ids)
    if with_tasks:
        tasks = [link.task for link in assignment.assignment_tasks.select_related("task")]
        rows = task_summaries(user, tasks)
        for row in rows:
            row["result"] = None if manage else _cell(cells[(user.id, row["id"])])
        data["tasks"] = rows
    return data


class MyAssignmentsView(APIView):
    """Assignments from every class I teach or belong to, nearest due date first."""

    def get(self, request):
        assignments = services.visible_assignments(request.user)
        return Response([assignment_data(request, a) for a in assignments])


class ClassAssignmentsView(APIView):
    def get(self, request, pk):
        classroom = classes.get_viewable(request.user, pk)
        return Response([assignment_data(request, a) for a in classroom.assignments.all()])

    def post(self, request, pk):
        classroom = classes.get_manageable(request.user, pk)
        serializer = AssignmentWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        assignment = services.save_assignment(
            request.user, classroom, dict(serializer.validated_data)
        )
        return Response(
            assignment_data(request, assignment, with_tasks=True), status=status.HTTP_201_CREATED
        )


class AssignmentDetailView(APIView):
    def get(self, request, pk):
        assignment = services.get_assignment(request.user, pk)
        return Response(assignment_data(request, assignment, with_tasks=True))

    def patch(self, request, pk):
        assignment = services.get_assignment(request.user, pk, manage=True)
        serializer = AssignmentWriteSerializer(assignment, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        assignment = services.save_assignment(
            request.user, assignment.classroom, dict(serializer.validated_data), assignment
        )
        return Response(assignment_data(request, assignment, with_tasks=True))

    def delete(self, request, pk):
        services.get_assignment(request.user, pk, manage=True).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AssignmentResultsView(APIView):
    """The teacher's table: one row per approved student, one cell per puzzle."""

    def get(self, request, pk):
        assignment = services.get_assignment(request.user, pk, manage=True)
        ids = services.task_ids(assignment)
        students = services.students(assignment.classroom)
        cells = services.results([s.id for s in students], ids, assignment.due_at)
        return Response(
            {
                "task_ids": ids,
                "students": [
                    {
                        "user": UserNameSerializer(student).data,
                        "rating": student.rating,
                        "progress": services.summary(cells, student.id, ids),
                        "cells": [_cell(cells[(student.id, task_id)]) for task_id in ids],
                    }
                    for student in students
                ],
            }
        )
