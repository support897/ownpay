<?php
/* Plugin Name: OwnPay Gateway
   Description: Card, Apple Pay, Google Pay and subscriptions through your own gateway. */
if(!defined('ABSPATH'))exit;
// Product setting: billing interval (day/week/month/year). Empty = one-time product.
add_action('woocommerce_product_options_general_product_data',function(){
 woocommerce_wp_select(['id'=>'_ownpay_interval','label'=>'OwnPay subscription','options'=>[''=>'One-time','day'=>'Daily','week'=>'Weekly','month'=>'Monthly','year'=>'Yearly']]);});
add_action('woocommerce_process_product_meta',function($id){update_post_meta($id,'_ownpay_interval',sanitize_text_field($_POST['_ownpay_interval']??''));});
add_action('plugins_loaded',function(){
 if(!class_exists('WC_Payment_Gateway'))return;
 class WC_OwnPay extends WC_Payment_Gateway{
  function __construct(){$this->id='ownpay';$this->method_title='OwnPay';$this->has_fields=false;
   $this->init_form_fields();$this->init_settings();$this->title='Card, Apple Pay, Google Pay';$this->enabled=$this->get_option('enabled');
   add_action('woocommerce_update_options_payment_gateways_'.$this->id,[$this,'process_admin_options']);
   add_action('woocommerce_api_ownpay',[$this,'webhook']);}
  function init_form_fields(){$this->form_fields=['enabled'=>['title'=>'Enable','type'=>'checkbox','default'=>'yes'],
   'url'=>['title'=>'Gateway URL (checkout links)','type'=>'text'],'api_url'=>['title'=>'Gateway API URL (server to server, optional)','type'=>'text'],
   'key'=>['title'=>'API key','type'=>'password'],'whsec'=>['title'=>'Webhook secret','type'=>'password']];}
  private function interval($o){foreach($o->get_items() as $i){$v=get_post_meta($i->get_product_id(),'_ownpay_interval',true);if($v)return $v;}return '';}
  function process_payment($id){$o=wc_get_order($id);$iv=$this->interval($o);
   $api=$this->get_option('api_url')?:$this->get_option('url');
   $body=['amount'=>(int)round($o->get_total()*100),'currency'=>$o->get_currency(),'order_id'=>(string)$id,'email'=>$o->get_billing_email(),
     'return_url'=>$this->get_return_url($o),'webhook_url'=>home_url('/?wc-api=ownpay')];
   if($iv){$body['mode']='subscription';$body['interval']=$iv;}
   $r=wp_remote_post($api.'/v1/sessions',['headers'=>['Authorization'=>'Bearer '.$this->get_option('key'),'Content-Type'=>'application/json'],'body'=>json_encode($body)]);
   $d=json_decode(wp_remote_retrieve_body($r),true);
   if(empty($d['url'])){wc_add_notice('Payment error','error');return;}
   $o->update_status('pending','Sent to OwnPay checkout');
   return ['result'=>'success','redirect'=>$d['url']];}
  private function parent($sub){$l=wc_get_orders(['meta_key'=>'_ownpay_sub','meta_value'=>$sub,'limit'=>1]);return $l?$l[0]:null;}
  function webhook(){$raw=file_get_contents('php://input');
   if(!hash_equals(hash_hmac('sha256',$raw,$this->get_option('whsec')),$_SERVER['HTTP_X_SIGNATURE']??'')){status_header(401);exit;}
   $d=json_decode($raw,true);$t=$d['type']??'';
   if($t==='payment.paid'||$t==='payment.failed'){$o=wc_get_order($d['order_id']);
     if($o&&$t==='payment.paid'&&!$o->is_paid()){if(!empty($d['subscription']))$o->update_meta_data('_ownpay_sub',$d['subscription']);$o->save();$o->payment_complete($d['id']);}
     elseif($o&&$t==='payment.failed')$o->update_status('failed','OwnPay: payment failed');}
   elseif($t==='invoice.paid'&&($p=$this->parent($d['subscription']))){
     $n=wc_create_order(['customer_id'=>$p->get_customer_id()]);
     foreach($p->get_items() as $i)$n->add_product($i->get_product(),$i->get_quantity());
     $n->set_address($p->get_address('billing'),'billing');$n->set_payment_method('ownpay');$n->calculate_totals();
     $n->update_meta_data('_ownpay_renewal_of',$p->get_id());$n->save();$n->payment_complete($d['id']);$n->add_order_note('OwnPay renewal paid');}
   elseif($t==='invoice.failed'&&($p=$this->parent($d['subscription'])))$p->add_order_note('OwnPay renewal failed (attempt '.$d['attempt'].')');
   elseif($t==='subscription.canceled'&&($p=$this->parent($d['subscription'])))$p->add_order_note('OwnPay subscription canceled: '.($d['reason']??''));
   status_header(200);exit;}
 }
 add_filter('woocommerce_payment_gateways',function($g){$g[]='WC_OwnPay';return $g;});
});
