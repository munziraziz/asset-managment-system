import React, { useState } from 'react';
import { useGetPendingReturnsQuery, useUpdateReturnStatusMutation } from '../../features/returns/returnsApi';
import { Button, Input, Modal, PageHeader, Panel, Select, StatusPill, Table, Textarea, IconCheckCircle } from '../../components/ui';
import { formatDate } from '../../utils/format';
import { notify } from '../../components/ui/notify';

const RMReturnsPage = () => {
  const { data: pendingReturns, isLoading } = useGetPendingReturnsQuery();
  const [updateStatus, { isLoading: isUpdating }] = useUpdateReturnStatusMutation();

  const [showModal, setShowModal] = useState(false);
  const [selectedReturn, setSelectedReturn] = useState(null);
  const [actionType, setActionType] = useState('Available');
  const [comment, setComment] = useState('');
  const [fine, setFine] = useState(0);

  const handleAccept = async (e) => {
    e.preventDefault();
    try {
      await updateStatus({ 
        id: selectedReturn.return_id, 
        data: { 
          status: 'Approved', 
          manager_action: actionType, 
          manager_comment: comment || `Asset returned - Condition: ${actionType}`,
          fine_amount: fine 
        } 
      }).unwrap();
      notify.success(`Return Accepted. ${fine > 0 ? `Fine of Rs. ${fine} applied to employee.` : 'No fine applied.'}`);
      setShowModal(false);
    } catch (err) {
      notify.error(err?.data?.error || 'Failed to update');
    }
  };

  const pendingList = Array.isArray(pendingReturns) ? pendingReturns : [];

  const openProcess = (ret) => {
    setSelectedReturn(ret);
    setActionType(ret.condition === 'Good' ? 'Available' : 'Under Maintenance');
    setFine(0);
    setComment('');
    setShowModal(true);
  };

  const columns = [
    { key: 'employee_name', label: 'Employee', className: 'font-semibold' },
    {
      key: 'asset',
      label: 'Asset',
      render: (ret) => (
        <div>
          <p className="font-medium">{ret.asset_tag}</p>
          <p className="text-xs text-muted">{ret.category_name}</p>
        </div>
      ),
    },
    {
      key: 'condition',
      label: 'Condition',
      render: (ret) => <StatusPill tone={ret.condition === 'Good' ? 'success' : 'danger'}>{ret.condition || '—'}</StatusPill>,
    },
    { key: 'manager_action', label: 'Manager suggests', render: (ret) => (ret.manager_action ? <StatusPill status={ret.manager_action} /> : '—') },
    { key: 'manager_comment', label: "Manager's comment", render: (ret) => <span className="text-sm text-muted">{ret.manager_comment || '—'}</span> },
    { key: 'return_date', label: 'Requested', render: (ret) => formatDate(ret.return_date), className: 'whitespace-nowrap' },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Reporting manager"
        title="Returns & fines"
        description="Make the final decision on returned assets: set the asset's next status and apply a fine if it came back damaged."
      />

      <Panel
        title="Waiting for your decision"
        subtitle={isLoading ? 'Loading…' : `${pendingList.length} return${pendingList.length === 1 ? '' : 's'} checked by managers`}
      >
        <Table
          columns={columns}
          data={isLoading ? [] : pendingList}
          rowKey={(ret) => ret.return_id}
          emptyText={isLoading ? 'Loading…' : 'No pending returns.'}
          actions={(ret) => (
            <Button size="sm" variant="success" icon={IconCheckCircle} onClick={() => openProcess(ret)}>
              Process return
            </Button>
          )}
        />
      </Panel>

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Process return & apply fine">
        <dl className="mb-5 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 rounded-lg bg-canvas p-4 text-sm">
          <dt className="text-muted">Employee</dt>
          <dd className="font-semibold">{selectedReturn?.employee_name}</dd>
          <dt className="text-muted">Asset</dt>
          <dd>
            {selectedReturn?.category_name} · {selectedReturn?.asset_tag}
          </dd>
          <dt className="text-muted">Condition</dt>
          <dd>{selectedReturn?.condition}</dd>
          <dt className="text-muted">Manager says</dt>
          <dd className="text-muted">{selectedReturn?.manager_comment || '—'}</dd>
        </dl>
        <form onSubmit={handleAccept}>
          <Select label="Asset next status" value={actionType} onChange={(e) => setActionType(e.target.value)}>
            <option value="Available">Available (good condition)</option>
            <option value="Under Maintenance">Under maintenance (damaged)</option>
            <option value="Retired">Retired (broken)</option>
          </Select>
          <Input
            label="Fine amount (Rs.)"
            type="number"
            min="0"
            value={fine}
            onChange={(e) => setFine(Number(e.target.value))}
            placeholder="0"
            hint="Leave at 0 for no fine."
          />
          <Textarea
            label="Your comment (RM)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Reason for fine or status…"
          />
          <div className="mt-4 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={isUpdating}>
              {isUpdating ? 'Processing…' : 'Confirm & apply'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default RMReturnsPage;
