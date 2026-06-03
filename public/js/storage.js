// public/js/storage.js
import { supabase, getOrganizationId, getCurrentUser } from './db.js';
import { logger } from './logger.js';

export const storage = {
  async uploadClientPhoto(clientId, file) {
    try {
      logger.info('upload_client_photo', { clientId });
      const orgId = await getOrganizationId();
      const user = await getCurrentUser();

      // Upload para storage
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
      const filePath = `clients/${clientId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('clients')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // Pegar URL pública
      const {
        data: { publicUrl },
      } = supabase.storage.from('clients').getPublicUrl(filePath);

      // Salvar URL no BD
      await supabase.from('file_uploads').insert([
        {
          organization_id: orgId,
          uploaded_by: user.id,
          bucket_name: 'clients',
          file_path: filePath,
          file_name: fileName,
          file_size: file.size,
          file_type: file.type,
          related_to_type: 'client',
          related_to_id: clientId,
          is_public: true,
        },
      ]);

      logger.info('client_photo_uploaded');
      return publicUrl;
    } catch (error) {
      logger.error('uploadClientPhoto', error);
      throw new Error('Erro ao fazer upload da foto');
    }
  },

  async uploadServiceImage(serviceId, file) {
    try {
      logger.info('upload_service_image', { serviceId });
      const orgId = await getOrganizationId();
      const user = await getCurrentUser();

      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
      const filePath = `services/${serviceId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('services')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from('services').getPublicUrl(filePath);

      await supabase.from('file_uploads').insert([
        {
          organization_id: orgId,
          uploaded_by: user.id,
          bucket_name: 'services',
          file_path: filePath,
          file_name: fileName,
          file_size: file.size,
          file_type: file.type,
          related_to_type: 'service',
          related_to_id: serviceId,
          is_public: true,
        },
      ]);

      logger.info('service_image_uploaded');
      return publicUrl;
    } catch (error) {
      logger.error('uploadServiceImage', error);
      throw new Error('Erro ao fazer upload da imagem');
    }
  },

  async uploadDocument(documentName, file) {
    try {
      logger.info('upload_document', { documentName });
      const orgId = await getOrganizationId();
      const user = await getCurrentUser();

      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}-${file.name}`;
      const filePath = `documents/${orgId}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('documents')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from('documents').getPublicUrl(filePath);

      await supabase.from('file_uploads').insert([
        {
          organization_id: orgId,
          uploaded_by: user.id,
          bucket_name: 'documents',
          file_path: filePath,
          file_name: fileName,
          file_size: file.size,
          file_type: file.type,
          is_public: false,
        },
      ]);

      logger.info('document_uploaded');
      return publicUrl;
    } catch (error) {
      logger.error('uploadDocument', error);
      throw new Error('Erro ao fazer upload do documento');
    }
  },

  async deleteFile(bucketName, filePath) {
    try {
      logger.info('delete_file', { bucketName, filePath });

      const { error } = await supabase.storage.from(bucketName).remove([filePath]);

      if (error) throw error;

      logger.info('file_deleted');
    } catch (error) {
      logger.error('deleteFile', error);
      throw new Error('Erro ao deletar arquivo');
    }
  },

  async getOrganizationFiles(limit = 100) {
    try {
      const orgId = await getOrganizationId();

      const { data, error } = await supabase
        .from('file_uploads')
        .select('*')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;

      return data || [];
    } catch (error) {
      logger.error('getOrganizationFiles', error);
      return [];
    }
  },
};

export default storage;
