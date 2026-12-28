import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCreateRequestMutation } from '../../features/requests/requestsApi';
import { useGetCategoriesQuery } from '../../features/categories/categoriesApi';
import { Button, Card, Input, PageHeader, Select, IconSend } from '../../components/ui';
import { notify } from '../../components/ui/notify';

const ManagerAssignPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { data: categories } = useGetCategoriesQuery();
  const [createRequest, { isLoading: isRequesting }] = useCreateRequestMutation();

  const [formData, setFormData] = useState({ category_id: '', reason: '' });
  const [employeeName, setEmployeeName] = useState('');
  const [employeeReason, setEmployeeReason] = useState('');
  const [managerComment, setManagerComment] = useState('');
  const [isMyself, setIsMyself] = useState(false);
  const [isCategoryLocked, setIsCategoryLocked] = useState(false);
  const [fallbackCategoryName, setFallbackCategoryName] = useState('');

  useEffect(() => {
    if (location.state) {
      const {
        employeeName,
        categoryId,
        categoryName,
        employeeReason,
        managerComment,
        strictCategory,
        isRedirected,
      } = location.state;

      const resolvedCategoryId =
        categoryId !== undefined && categoryId !== null ? String(categoryId) : '';

      setFormData({
        category_id: resolvedCategoryId,
        reason: employeeReason || '',
      });
      setEmployeeName(employeeName || '');
      setEmployeeReason(employeeReason || '');
      setManagerComment(managerComment || '');
      setFallbackCategoryName(categoryName || '');
      setIsMyself(false);
      setIsCategoryLocked(
        Boolean(strictCategory || isRedirected) && Boolean(resolvedCategoryId)
      );
    } else {
      setIsMyself(true);
      setEmployeeName('Myself (Manager)');
      setIsCategoryLocked(false);
      setFallbackCategoryName('');
    }
  }, [location.state]);

  const handleRequest = async (e) => {
    e.preventDefault();
    try {
      await createRequest({
        ...formData,
        is_self_request: isMyself,
      }).unwrap();

      setFormData({ category_id: '', reason: '' });
      setIsCategoryLocked(false);
      notify.success(
        isMyself
          ? 'Request auto-approved by Manager and sent to Reporting Manager!'
          : 'Request sent to Reporting Manager successfully!'
      );
      navigate('/manager/requests');
    } catch (err) {
      notify.error(err?.data?.error || 'Failed to send request');
    }
  };

  const hasMatchingCategory = categories?.some(
    (cat) => String(cat.category_id) === String(formData.category_id)
  );

  return (
    <div>
      <PageHeader
        eyebrow="Manager"
        title={isMyself ? 'Request an asset for yourself' : 'Request an asset from your RM'}
        description={
          isMyself
            ? 'Your own requests are approved by you automatically and go straight to your Reporting Manager.'
            : "Send this employee's approved request on to your Reporting Manager."
        }
      />

      <Card className="max-w-2xl">
        {!isMyself && employeeName && (
          <dl className="mb-6 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 rounded-lg bg-info/8 p-4 text-sm">
            <dt className="text-muted">Employee</dt>
            <dd className="font-semibold">{employeeName}</dd>
            <dt className="text-muted">Employee&apos;s reason</dt>
            <dd>{employeeReason || 'N/A'}</dd>
            <dt className="text-muted">Your comment</dt>
            <dd>{managerComment || 'N/A'}</dd>
          </dl>
        )}

        <form onSubmit={handleRequest}>
          <Select
            label="Asset category"
            required
            disabled={isCategoryLocked}
            value={formData.category_id}
            onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
            hint={isCategoryLocked ? "Locked to match the employee's approved request." : undefined}
          >
            <option value="">Choose a category</option>
            {!hasMatchingCategory && formData.category_id && (
              <option value={formData.category_id}>{fallbackCategoryName || `Category ${formData.category_id}`}</option>
            )}
            {categories?.map((cat) => (
              <option key={cat.category_id} value={String(cat.category_id)}>
                {cat.category_name}
              </option>
            ))}
          </Select>
          <Input
            label="Reason"
            required
            placeholder="Why is this needed?"
            value={formData.reason}
            onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
          />
          <Button type="submit" size="lg" icon={IconSend} disabled={isRequesting} className="mt-3 w-full">
            {isRequesting ? 'Sending request…' : 'Send request to Reporting Manager'}
          </Button>
        </form>
      </Card>
    </div>
  );
};

export default ManagerAssignPage;
