import React, { useEffect, useState } from 'react';
import {
  useGetMyRequestsQuery,
  useMarkRequestsAsReadMutation,
} from '../../features/requests/requestsApi';
import { PageHeader, Panel, StatusPill, Table, Tabs } from '../../components/ui';
import { formatDate } from '../../utils/format';

const EmployeeRequestsPage = () => {
  const { data: myRequests, isLoading, refetch } = useGetMyRequestsQuery();
  const [markAsRead] = useMarkRequestsAsReadMutation();

  useEffect(() => {
    refetch();
  }, [refetch]);

  // Mark rejected requests as read when the page opens (removes the glow)
  useEffect(() => {
    if (myRequests && myRequests.length > 0) {
      const hasUnreadReject = myRequests.some(
        (r) => r.status === 'Rejected' && r.is_read === false
      );
      if (hasUnreadReject) {
        markAsRead();
      }
    }
  }, [myRequests, markAsRead]);

  const getStatusColor = (status) => {
    if (status === 'Approved_By_RM') return 'bg-green-100 text-green-700 border border-green-200';
    if (status === 'Approved_By_Manager') return 'bg-blue-100 text-blue-700 border border-blue-200';
    if (status === 'Rejected') return 'bg-red-100 text-red-700 border border-red-200';
    return 'bg-yellow-100 text-yellow-700 border border-yellow-200';
  };

  const [tab, setTab] = useState('all');
  const list = Array.isArray(myRequests) ? myRequests : [];
  const groupOf = (r) =>
    r.status === 'Rejected' ? 'rejected' : r.status === 'Approved_By_RM' ? 'approved' : 'open';
  const countOf = (g) => list.filter((r) => groupOf(r) === g).length;
  const rows = tab === 'all' ? list : list.filter((r) => groupOf(r) === tab);

  const STEP_LABEL = {
    Pending: 'Waiting for manager',
    Approved_By_Manager: 'Waiting for Reporting Manager',
    Approved_By_RM: 'Approved',
    Rejected: 'Rejected',
  };

  const columns = [
    { key: 'category_name', label: 'Category', className: 'font-semibold' },
    { key: 'reason', label: 'My reason', render: (req) => <span className="text-muted">{req.reason || '—'}</span> },
    { key: 'request_date', label: 'Date', render: (req) => formatDate(req.request_date), className: 'whitespace-nowrap' },
    {
      key: 'status',
      label: 'Status',
      render: (req) => <StatusPill status={req.status}>{STEP_LABEL[req.status] || undefined}</StatusPill>,
    },
    {
      key: 'manager_comment',
      label: "Manager's comment",
      render: (req) => <span className="text-sm text-muted">{req.manager_comment || '—'}</span>,
    },
    {
      key: 'rm_comment',
      label: "RM's comment",
      render: (req) => <span className="text-sm text-muted">{req.rm_comment || '—'}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="My workspace"
        title="My requests"
        description="Every asset you asked for and where it is in the approval chain: your manager first, then your Reporting Manager."
      />

      <Panel
        title="Asset requests"
        subtitle={isLoading ? 'Loading…' : `${list.length} request${list.length === 1 ? '' : 's'} in total`}
        toolbar={
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'all', label: 'All', count: list.length },
              { value: 'open', label: 'In progress', count: countOf('open') },
              { value: 'approved', label: 'Approved', count: countOf('approved') },
              { value: 'rejected', label: 'Rejected', count: countOf('rejected') },
            ]}
          />
        }
      >
        <Table
          columns={columns}
          data={isLoading ? [] : rows}
          rowKey={(req) => req.request_id}
          emptyText={isLoading ? 'Loading requests…' : "You haven't made any requests yet."}
        />
      </Panel>
    </div>
  );
};

export default EmployeeRequestsPage;
