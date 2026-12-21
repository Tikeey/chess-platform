from django.db.models import Q
from rest_framework.decorators import api_view
from rest_framework.response import Response

from apps.accounts.models import TeacherRequest, User
from apps.classes.models import Membership
from .models import Notification


def membership_changed(member):
    # A new request or decision replaces the now obsolete action.
    items = Notification.objects.filter(membership=member, assignment=None)
    items.delete()
    pending = member.status == Membership.Status.PENDING
    recipient = member.classroom.owner_id if pending else member.user_id
    Notification.objects.create(recipient_id=recipient, membership=member)


def teacher_changed(application):
    Notification.objects.filter(teacher_request=application).delete()
    if application.status == TeacherRequest.Status.PENDING:
        admins = User.objects.filter(role=User.Role.ADMIN, is_active=True)
        Notification.objects.bulk_create(
            Notification(recipient=admin, teacher_request=application) for admin in admins
        )
    else:
        Notification.objects.create(recipient_id=application.user_id, teacher_request=application)


def assigned(assignment):
    members = assignment.classroom.memberships.filter(status=Membership.Status.APPROVED)
    Notification.objects.bulk_create(
        Notification(recipient_id=m.user_id, membership=m, assignment=assignment)
        for m in members.exclude(user_id=assignment.created_by_id)
    )


def inbox(user):
    items = Notification.objects.filter(recipient=user)
    if user.role != User.Role.ADMIN:
        items = items.exclude(teacher_request__status=TeacherRequest.Status.PENDING)
    return items.filter(
        Q(assignment=None)
        | Q(membership__user=user, membership__status=Membership.Status.APPROVED)
    )


def serialize(item):
    data = dict(id=item.pk, read=item.read, created_at=item.created_at)
    if item.teacher_request_id:
        application = item.teacher_request
        pending = application.status == TeacherRequest.Status.PENDING
        return dict(data, kind="teacher_" + application.status,
                    name=application.user.username if pending else "",
                    path="/admin/teacher-requests" if pending else "/profile")
    member = item.membership
    title = member.classroom.title
    if item.assignment_id:
        return dict(data, kind="assignment", title=title, task=item.assignment.title,
                    path=f"/assignments/{item.assignment_id}")
    pending = member.status == Membership.Status.PENDING
    return dict(data, kind="join_" + member.status, title=title,
                name=member.user.username if pending else "",
                path=f"/classes/{member.classroom_id}" + ("?tab=members" if pending else ""))


@api_view(["GET"])
def notifications(request):
    items = inbox(request.user)
    rows = items.select_related(
        "assignment", "membership__classroom", "membership__user", "teacher_request__user"
    )[:30]
    return Response({
        "user_id": request.user.pk,
        "unread": items.filter(read=False).count(),
        "items": [serialize(item) for item in rows],
    })


@api_view(["POST"])
def mark_read(request, pk=None):
    items = inbox(request.user)
    if pk is not None:
        items = items.filter(pk=pk)
    items.filter(read=False).update(read=True)
    return Response(status=204)
